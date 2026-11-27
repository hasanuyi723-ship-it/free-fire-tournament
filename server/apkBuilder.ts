import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const BUILDER_DIR = path.join(ROOT_DIR, 'android-builder');
const BASE_APK_PATH = path.join(BUILDER_DIR, 'base-tatour.apk');
const SIGNING_KEY_PATH = path.join(BUILDER_DIR, 'signing-key.pem');
const SIGNING_CERT_DER_PATH = path.join(BUILDER_DIR, 'signing-cert.der');

export interface ApkBuildOptions {
  targetUrl: string;
  fallbackUrl?: string;
  appName?: string;
  versionName?: string;
}

export interface ApkBuildResult {
  buffer: Buffer;
  filename: string;
  sha256: string;
  packageName: string;
  versionName: string;
  targetUrl: string;
  sizeBytes: number;
  builtAt: string;
}

interface ZipEntryRaw {
  name: string;
  method: number;
  crc32: number;
  uncompressedSize: number;
  compressedData: Buffer;
  dosTime: number;
  dosDate: number;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeCrc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function u16(val: number): Buffer {
  const b = Buffer.allocUnsafe(2);
  b.writeUInt16LE(val & 0xffff, 0);
  return b;
}

function u32(val: number): Buffer {
  const b = Buffer.allocUnsafe(4);
  b.writeUInt32LE(val >>> 0, 0);
  return b;
}

function u64(val: bigint | number): Buffer {
  const b = Buffer.allocUnsafe(8);
  b.writeBigUInt64LE(BigInt(val), 0);
  return b;
}

function lp(buf: Buffer): Buffer {
  return Buffer.concat([u32(buf.length), buf]);
}

function parseBaseApkEntries(apkBuf: Buffer): ZipEntryRaw[] {
  let eocdOffset = -1;
  const minOffset = Math.max(0, apkBuf.length - 65557);
  for (let i = apkBuf.length - 22; i >= minOffset; i--) {
    if (
      apkBuf[i] === 0x50 &&
      apkBuf[i + 1] === 0x4b &&
      apkBuf[i + 2] === 0x05 &&
      apkBuf[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid base APK: EOCD record not found.');
  }

  const totalEntries = apkBuf.readUInt16LE(eocdOffset + 10);
  const cdOffset = apkBuf.readUInt32LE(eocdOffset + 16);

  const entries: ZipEntryRaw[] = [];
  let ptr = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    const sig = apkBuf.readUInt32LE(ptr);
    if (sig !== 0x02014b50) {
      throw new Error('Invalid base APK: Central Directory signature mismatch.');
    }
    const method = apkBuf.readUInt16LE(ptr + 10);
    const dosTime = apkBuf.readUInt16LE(ptr + 12);
    const dosDate = apkBuf.readUInt16LE(ptr + 14);
    const crc32 = apkBuf.readUInt32LE(ptr + 16);
    const compressedSize = apkBuf.readUInt32LE(ptr + 20);
    const uncompressedSize = apkBuf.readUInt32LE(ptr + 24);
    const nameLen = apkBuf.readUInt16LE(ptr + 28);
    const extraLen = apkBuf.readUInt16LE(ptr + 30);
    const commentLen = apkBuf.readUInt16LE(ptr + 32);
    const localOffset = apkBuf.readUInt32LE(ptr + 42);
    const name = apkBuf.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');

    ptr += 46 + nameLen + extraLen + commentLen;

    if (name.startsWith('META-INF/')) {
      continue;
    }

    const lfhSig = apkBuf.readUInt32LE(localOffset);
    if (lfhSig !== 0x04034b50) {
      throw new Error(`Invalid local header for ${name}`);
    }
    const lfhNameLen = apkBuf.readUInt16LE(localOffset + 26);
    const lfhExtraLen = apkBuf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lfhNameLen + lfhExtraLen;
    const compressedData = Buffer.from(apkBuf.subarray(dataStart, dataStart + compressedSize));

    entries.push({
      name,
      method,
      crc32,
      uncompressedSize,
      compressedData,
      dosTime,
      dosDate,
    });
  }

  return entries;
}

function computeApkV2Digest(sections: Buffer[]): Buffer {
  const CHUNK_SIZE = 1024 * 1024;
  const chunkDigests: Buffer[] = [];

  for (const section of sections) {
    if (section.length === 0) continue;
    for (let off = 0; off < section.length; off += CHUNK_SIZE) {
      const end = Math.min(section.length, off + CHUNK_SIZE);
      const chunk = section.subarray(off, end);
      const header = Buffer.allocUnsafe(5);
      header[0] = 0xa5;
      header.writeUInt32LE(chunk.length, 1);
      const h = crypto.createHash('sha256').update(header).update(chunk).digest();
      chunkDigests.push(h);
    }
  }

  const topHeader = Buffer.allocUnsafe(5);
  topHeader[0] = 0x5a;
  topHeader.writeUInt32LE(chunkDigests.length, 1);
  const topHash = crypto.createHash('sha256').update(topHeader);
  for (const d of chunkDigests) {
    topHash.update(d);
  }
  return topHash.digest();
}

const apkCache = new Map<string, ApkBuildResult>();

export function isApkBuilderReady(): boolean {
  return (
    fs.existsSync(BASE_APK_PATH) &&
    fs.existsSync(SIGNING_KEY_PATH) &&
    fs.existsSync(SIGNING_CERT_DER_PATH)
  );
}

export function buildSignedApk(options: ApkBuildOptions): ApkBuildResult {
  const cleanUrl = options.targetUrl.trim().replace(/\/+$/, '');
  const cleanFallback = (options.fallbackUrl || cleanUrl).trim().replace(/\/+$/, '');
  const appName = (options.appName || 'T A TOUR').trim() || 'T A TOUR';
  const versionName = (options.versionName || '1.0.0').trim() || '1.0.0';

  const cacheKey = `${cleanUrl}|${cleanFallback}|${appName}|${versionName}`;
  const cached = apkCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  if (!isApkBuilderReady()) {
    throw new Error('Android APK base template or signing key is missing.');
  }

  const baseBuf = fs.readFileSync(BASE_APK_PATH);
  const privateKeyPem = fs.readFileSync(SIGNING_KEY_PATH, 'utf8');
  const certDer = fs.readFileSync(SIGNING_CERT_DER_PATH);
  const pubKeyDer = crypto
    .createPublicKey(privateKeyPem)
    .export({type: 'spki', format: 'der'}) as Buffer;

  const builtAt = new Date().toISOString();
  const configPayload = Buffer.from(
    JSON.stringify(
      {
        appName,
        packageName: 'com.tatour.esports',
        versionName,
        url: cleanUrl,
        fallbackUrl: cleanFallback,
        themeColor: '#030304',
        builtAt,
      },
      null,
      2,
    ),
    'utf8',
  );

  const entries = parseBaseApkEntries(baseBuf).map((entry) => {
    if (entry.name === 'assets/app_config.json') {
      return {
        ...entry,
        method: 0,
        crc32: computeCrc32(configPayload),
        uncompressedSize: configPayload.length,
        compressedData: configPayload,
      };
    }
    return entry;
  });

  // 1. Write ZIP contents with 4-byte alignment on all STORE entries (including resources.arsc)
  const contentParts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    let extraBuf = Buffer.alloc(0);
    if (entry.method === 0) {
      const dataOffset = offset + 30 + nameBuf.length;
      const pad = (4 - (dataOffset % 4)) % 4;
      if (pad > 0) {
        extraBuf = Buffer.alloc(pad, 0);
      }
    }

    const lfh = Buffer.allocUnsafe(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4); // version needed
    lfh.writeUInt16LE(0, 6); // flags
    lfh.writeUInt16LE(entry.method, 8);
    lfh.writeUInt16LE(entry.dosTime, 10);
    lfh.writeUInt16LE(entry.dosDate, 12);
    lfh.writeUInt32LE(entry.crc32 >>> 0, 14);
    lfh.writeUInt32LE(entry.compressedData.length, 18);
    lfh.writeUInt32LE(entry.uncompressedSize, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(extraBuf.length, 28);

    const localOffset = offset;
    contentParts.push(lfh, nameBuf, extraBuf, entry.compressedData);
    offset += lfh.length + nameBuf.length + extraBuf.length + entry.compressedData.length;

    const cdh = Buffer.allocUnsafe(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4); // version made by
    cdh.writeUInt16LE(20, 6); // version needed
    cdh.writeUInt16LE(0, 8); // flags
    cdh.writeUInt16LE(entry.method, 10);
    cdh.writeUInt16LE(entry.dosTime, 12);
    cdh.writeUInt16LE(entry.dosDate, 14);
    cdh.writeUInt32LE(entry.crc32 >>> 0, 16);
    cdh.writeUInt32LE(entry.compressedData.length, 20);
    cdh.writeUInt32LE(entry.uncompressedSize, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30); // extra len in CD
    cdh.writeUInt16LE(0, 32); // comment len
    cdh.writeUInt16LE(0, 34); // disk start
    cdh.writeUInt16LE(0, 36); // internal attrs
    cdh.writeUInt32LE(0, 38); // external attrs
    cdh.writeUInt32LE(localOffset, 42);
    cdParts.push(cdh, nameBuf);
  }

  const contentsBuf = Buffer.concat(contentParts);
  const cdBuf = Buffer.concat(cdParts);

  // 2. Construct EOCD for digest calculation (cdOffset = contentsBuf.length)
  const eocdForDigest = Buffer.allocUnsafe(22);
  eocdForDigest.writeUInt32LE(0x06054b50, 0);
  eocdForDigest.writeUInt16LE(0, 4);
  eocdForDigest.writeUInt16LE(0, 6);
  eocdForDigest.writeUInt16LE(entries.length, 8);
  eocdForDigest.writeUInt16LE(entries.length, 10);
  eocdForDigest.writeUInt32LE(cdBuf.length, 12);
  eocdForDigest.writeUInt32LE(contentsBuf.length, 16);
  eocdForDigest.writeUInt16LE(0, 20);

  // 3. APK Signature Scheme v2 (ID 0x7109871a, RSA-SHA256 0x0103)
  const APK_SIG_V2_ID = 0x7109871a;
  const SIG_ALG_RSA_SHA256 = 0x0103;
  const topDigest = computeApkV2Digest([contentsBuf, cdBuf, eocdForDigest]);

  const digestEntry = lp(Buffer.concat([u32(SIG_ALG_RSA_SHA256), lp(topDigest)]));
  const digestsSeq = lp(digestEntry);
  const certsSeq = lp(lp(certDer));
  const attrsSeq = lp(Buffer.alloc(0));
  const signedData = Buffer.concat([digestsSeq, certsSeq, attrsSeq]);

  const signature = crypto.sign('RSA-SHA256', signedData, privateKeyPem);
  const sigEntry = lp(Buffer.concat([u32(SIG_ALG_RSA_SHA256), lp(signature)]));
  const sigsSeq = lp(sigEntry);

  const signerBlock = lp(Buffer.concat([lp(signedData), sigsSeq, lp(pubKeyDer)]));
  const v2Value = lp(signerBlock);

  const pairHeader = Buffer.concat([u64(4 + v2Value.length), u32(APK_SIG_V2_ID)]);
  const pairsBuf = Buffer.concat([pairHeader, v2Value]);

  const blockSizeExclHeader = BigInt(pairsBuf.length + 8 + 16);
  const magic = Buffer.from('APK Sig Block 42', 'ascii');
  const signingBlock = Buffer.concat([
    u64(blockSizeExclHeader),
    pairsBuf,
    u64(blockSizeExclHeader),
    magic,
  ]);

  // 4. Final EOCD pointing to Central Directory after the APK Signing Block
  const finalCdOffset = contentsBuf.length + signingBlock.length;
  const finalEocd = Buffer.from(eocdForDigest);
  finalEocd.writeUInt32LE(finalCdOffset, 16);

  const finalApk = Buffer.concat([contentsBuf, signingBlock, cdBuf, finalEocd]);
  const sha256 = crypto.createHash('sha256').update(finalApk).digest('hex');

  const result: ApkBuildResult = {
    buffer: finalApk,
    filename: 'T-A-TOUR-v1.0.0.apk',
    sha256,
    packageName: 'com.tatour.esports',
    versionName,
    targetUrl: cleanUrl,
    sizeBytes: finalApk.length,
    builtAt,
  };

  if (apkCache.size > 16) {
    apkCache.clear();
  }
  apkCache.set(cacheKey, result);
  return result;
}
