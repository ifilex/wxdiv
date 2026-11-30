var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express = __toESM(require("express"), 1);
var import_http = __toESM(require("http"), 1);
var import_node_fs3 = __toESM(require("node:fs"), 1);
var import_path = __toESM(require("path"), 1);
var import_vite = require("vite");
var import_genai2 = require("@google/genai");
var import_dotenv = __toESM(require("dotenv"), 1);

// src/server/androidCloudCompiler.ts
var import_node_forge = __toESM(require("node-forge"), 1);
var import_node_crypto = __toESM(require("node:crypto"), 1);
var import_node_child_process = require("node:child_process");
var import_node_util = require("node:util");
var import_jszip = __toESM(require("jszip"), 1);
var execFileAsync = (0, import_node_util.promisify)(import_node_child_process.execFile);
function formatColonHex(hex) {
  return hex.toUpperCase().match(/.{1,2}/g)?.join(":") || hex.toUpperCase();
}
function computeCertFingerprints(cert) {
  const derBytes = import_node_forge.default.asn1.toDer(import_node_forge.default.pki.certificateToAsn1(cert)).getBytes();
  const buf = Buffer.from(derBytes, "binary");
  return {
    sha256: formatColonHex(import_node_crypto.default.createHash("sha256").update(buf).digest("hex")),
    sha1: formatColonHex(import_node_crypto.default.createHash("sha1").update(buf).digest("hex")),
    md5: formatColonHex(import_node_crypto.default.createHash("md5").update(buf).digest("hex"))
  };
}
async function checkCommandExists(cmd, args = ["--version"]) {
  try {
    await execFileAsync(cmd, args, { timeout: 2500 });
    return true;
  } catch {
    return false;
  }
}
async function getCloudCompilerCapabilities() {
  const [hasJava, hasGradle] = await Promise.all([
    checkCommandExists("java", ["-version"]),
    checkCommandExists("gradle", ["-version"])
  ]);
  const hasAndroidSdk = Boolean(process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT);
  return {
    cryptoSigning: true,
    pkcs12Supported: true,
    pkcs7JarSigning: true,
    hasJava,
    hasGradle,
    hasAndroidSdk,
    hasLocalAndroidSdk: hasJava && hasAndroidSdk,
    hasRemoteRunner: false,
    remoteRunnerUrlConfigured: false,
    githubActionsSupported: false
  };
}
function generateReleaseKeystore(input) {
  const alias = (input.alias || "wxdiv-release").replace(/[^a-zA-Z0-9._-]/g, "") || "wxdiv-release";
  const storePassword = input.storePassword && input.storePassword.length >= 6 ? input.storePassword : "wxdiv2026release";
  const keyPassword = input.keyPassword && input.keyPassword.length >= 6 ? input.keyPassword : storePassword;
  const keySize = input.keySize === 4096 ? 4096 : 2048;
  const validityYears = Math.min(50, Math.max(10, Number(input.validityYears) || 25));
  const commonName = (input.commonName || "WXDIV Publisher").trim().slice(0, 64);
  const organizationUnit = (input.organizationUnit || "Mobile Studio").trim().slice(0, 64);
  const organization = (input.organization || "Winebox Digital").trim().slice(0, 64);
  const locality = (input.locality || "Madrid").trim().slice(0, 64);
  const state = (input.state || "Madrid").trim().slice(0, 64);
  const country = ((input.country || "ES").trim().toUpperCase().replace(/[^A-Z]/g, "") || "ES").slice(0, 2);
  const keys = import_node_forge.default.pki.rsa.generateKeyPair(keySize);
  const cert = import_node_forge.default.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = import_node_crypto.default.randomBytes(8).toString("hex");
  const now = /* @__PURE__ */ new Date();
  const validUntil = new Date(now);
  validUntil.setFullYear(now.getFullYear() + validityYears);
  cert.validity.notBefore = now;
  cert.validity.notAfter = validUntil;
  const attrs = [
    { name: "commonName", value: commonName },
    { shortName: "OU", value: organizationUnit },
    { name: "organizationName", value: organization },
    { name: "localityName", value: locality },
    { shortName: "ST", value: state },
    { name: "countryName", value: country }
  ];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.setExtensions([
    { name: "basicConstraints", cA: false },
    {
      name: "keyUsage",
      digitalSignature: true,
      nonRepudiation: true,
      keyEncipherment: true
    },
    {
      name: "extKeyUsage",
      codeSigning: true
    },
    { name: "subjectKeyIdentifier" }
  ]);
  cert.sign(keys.privateKey, import_node_forge.default.md.sha256.create());
  const p12Asn1 = import_node_forge.default.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], storePassword, {
    friendlyName: alias,
    algorithm: "3des",
    generateLocalKeyId: true
  });
  const p12Der = import_node_forge.default.asn1.toDer(p12Asn1).getBytes();
  const keystoreP12Base64 = Buffer.from(p12Der, "binary").toString("base64");
  const uploadCertificatePem = import_node_forge.default.pki.certificateToPem(cert);
  const fingerprints = computeCertFingerprints(cert);
  const subjectString = `CN=${commonName}, OU=${organizationUnit}, O=${organization}, L=${locality}, ST=${state}, C=${country}`;
  const keystoreProperties = `# WXDIV 3.0 Release Signing Configuration
storeFile=signing/release-keystore.p12
storeType=PKCS12
storePassword=${storePassword}
keyAlias=${alias}
keyPassword=${keyPassword}
`;
  const gradleSigningSnippet = `signingConfigs {
    release {
        storeFile file("signing/release-keystore.p12")
        storeType "PKCS12"
        storePassword props["storePassword"]
        keyAlias props["keyAlias"]
        keyPassword props["keyPassword"]
    }
}`;
  return {
    alias,
    keySize,
    validityYears,
    validFrom: now.toISOString(),
    validUntil: validUntil.toISOString(),
    subject: subjectString,
    serialNumber: cert.serialNumber,
    keystoreP12Base64,
    uploadCertificatePem,
    keystoreProperties,
    gradleSigningSnippet,
    fingerprints
  };
}
function inspectKeystoreP12(p12Base64, password) {
  const der = Buffer.from(p12Base64, "base64").toString("binary");
  const asn1 = import_node_forge.default.asn1.fromDer(der);
  const p12 = import_node_forge.default.pkcs12.pkcs12FromAsn1(asn1, password);
  const certBags = p12.getBags({ bagType: import_node_forge.default.pki.oids.certBag })[import_node_forge.default.pki.oids.certBag] || [];
  const keyBags = p12.getBags({ bagType: import_node_forge.default.pki.oids.pkcs8ShroudedKeyBag })[import_node_forge.default.pki.oids.pkcs8ShroudedKeyBag] || p12.getBags({ bagType: import_node_forge.default.pki.oids.keyBag })[import_node_forge.default.pki.oids.keyBag] || [];
  if (certBags.length === 0 || !certBags[0].cert) {
    throw new Error("El archivo PKCS#12 no contiene ning\xFAn certificado X.509 v\xE1lido.");
  }
  if (keyBags.length === 0 || !keyBags[0].key) {
    throw new Error("El archivo PKCS#12 no contiene ninguna clave privada para firmar.");
  }
  const certBag = certBags[0];
  const cert = certBag.cert;
  const friendlyName = certBag.attributes?.friendlyName && certBag.attributes.friendlyName[0] || keyBags[0].attributes?.friendlyName && keyBags[0].attributes.friendlyName[0] || "wxdiv-release";
  const subjectParts = cert.subject.attributes.map(
    (a) => `${a.shortName || a.name}=${a.value}`
  );
  const fingerprints = computeCertFingerprints(cert);
  const uploadCertificatePem = import_node_forge.default.pki.certificateToPem(cert);
  return {
    alias: friendlyName,
    subject: subjectParts.join(", "),
    serialNumber: cert.serialNumber,
    validFrom: cert.validity.notBefore.toISOString(),
    validUntil: cert.validity.notAfter.toISOString(),
    fingerprints,
    uploadCertificatePem,
    hasPrivateKey: true
  };
}
async function signPackageManifestArchive(params) {
  const { entries, keystoreP12Base64, password } = params;
  const der = Buffer.from(keystoreP12Base64, "base64").toString("binary");
  const asn1 = import_node_forge.default.asn1.fromDer(der);
  const p12 = import_node_forge.default.pkcs12.pkcs12FromAsn1(asn1, password);
  const certBags = p12.getBags({ bagType: import_node_forge.default.pki.oids.certBag })[import_node_forge.default.pki.oids.certBag] || [];
  const keyBags = p12.getBags({ bagType: import_node_forge.default.pki.oids.pkcs8ShroudedKeyBag })[import_node_forge.default.pki.oids.pkcs8ShroudedKeyBag] || p12.getBags({ bagType: import_node_forge.default.pki.oids.keyBag })[import_node_forge.default.pki.oids.keyBag] || [];
  if (!certBags[0]?.cert || !keyBags[0]?.key) {
    throw new Error("No se pudo extraer la clave privada y certificado del keystore.");
  }
  const cert = certBags[0].cert;
  const privateKey = keyBags[0].key;
  const fingerprints = computeCertFingerprints(cert);
  const zip = new import_jszip.default();
  let manifestText = "Manifest-Version: 1.0\r\nCreated-By: WXDIV 3.0 Cloud Signer (node-forge)\r\n\r\n";
  let sfSections = "";
  for (const entry of entries) {
    const cleanPath = entry.path.replace(/^\/+/, "");
    if (!cleanPath || cleanPath.startsWith("META-INF/")) continue;
    const rawBuf = Buffer.from(entry.contentBase64, "base64");
    zip.file(cleanPath, rawBuf);
    const sha256B64 = import_node_crypto.default.createHash("sha256").update(rawBuf).digest("base64");
    const section = `Name: ${cleanPath}\r
SHA-256-Digest: ${sha256B64}\r
\r
`;
    manifestText += section;
    const sectionDigestB64 = import_node_crypto.default.createHash("sha256").update(Buffer.from(section, "utf8")).digest("base64");
    sfSections += `Name: ${cleanPath}\r
SHA-256-Digest: ${sectionDigestB64}\r
\r
`;
  }
  const manifestDigestB64 = import_node_crypto.default.createHash("sha256").update(Buffer.from(manifestText, "utf8")).digest("base64");
  const sfText = `Signature-Version: 1.0\r
Created-By: WXDIV 3.0 Cloud Signer\r
SHA-256-Digest-Manifest: ${manifestDigestB64}\r
\r
` + sfSections;
  const p7 = import_node_forge.default.pkcs7.createSignedData();
  p7.content = import_node_forge.default.util.createBuffer(sfText, "utf8");
  p7.addCertificate(cert);
  p7.addSigner({
    key: privateKey,
    certificate: cert,
    digestAlgorithm: import_node_forge.default.pki.oids.sha256,
    authenticatedAttributes: [
      { type: import_node_forge.default.pki.oids.contentType, value: import_node_forge.default.pki.oids.data },
      { type: import_node_forge.default.pki.oids.messageDigest },
      { type: import_node_forge.default.pki.oids.signingTime, value: /* @__PURE__ */ new Date() }
    ]
  });
  p7.sign({ detached: true });
  const p7DerBytes = import_node_forge.default.asn1.toDer(p7.toAsn1()).getBytes();
  const p7DerBuf = Buffer.from(p7DerBytes, "binary");
  zip.file("META-INF/MANIFEST.MF", manifestText);
  zip.file("META-INF/WXDIV.SF", sfText);
  zip.file("META-INF/WXDIV.RSA", p7DerBuf);
  const signedZipBase64 = await zip.generateAsync({
    type: "base64",
    compression: "DEFLATE",
    compressionOptions: { level: 6 }
  });
  const subject = cert.subject.attributes.map((a) => `${a.shortName || a.name}=${a.value}`).join(", ");
  return {
    verified: true,
    algorithm: "SHA256withRSA (PKCS#7 / JAR v1 + PKCS#12)",
    signedFilesCount: entries.length,
    signerSubject: subject,
    sha256Fingerprint: fingerprints.sha256,
    sha1Fingerprint: fingerprints.sha1,
    manifestPreview: manifestText.slice(0, 1200),
    signatureFilePreview: sfText.slice(0, 1200),
    pkcs7SizeBytes: p7DerBuf.length,
    signedZipBase64
  };
}

// src/server/expressCloudCompiler.ts
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_path = __toESM(require("node:path"), 1);
var import_node_crypto2 = __toESM(require("node:crypto"), 1);
var import_jszip2 = __toESM(require("jszip"), 1);
var BUILDS_ROOT = import_node_path.default.resolve(process.cwd(), ".wxdiv-cloud-builds");
var FALLBACK_PNG_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
function ensureBuildsRoot() {
  if (!import_node_fs.default.existsSync(BUILDS_ROOT)) {
    import_node_fs.default.mkdirSync(BUILDS_ROOT, { recursive: true });
  }
}
function slugifyTitle(raw) {
  const cleaned = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 28);
  return cleaned || "mi-idea";
}
function escapeHtmlAttr(text) {
  return text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function injectPwaIntoHtml(html, title) {
  const safeTitle = escapeHtmlAttr(title);
  const pwaHeadSnippet = `
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="${safeTitle}" />
  <meta name="theme-color" content="#7C2D48" />
  <link rel="manifest" href="./manifest.webmanifest" />
  <link rel="icon" type="image/png" href="./icon-192.png" />
  <link rel="apple-touch-icon" href="./icon-192.png" />`;
  const swSnippet = `
  <script>
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function() {
        navigator.serviceWorker.register('./sw.js').catch(function() {});
      });
    }
  </script>`;
  let out = html;
  if (/<\/head>/i.test(out)) {
    out = out.replace(/<\/head>/i, `${pwaHeadSnippet}
</head>`);
  } else {
    out = `${pwaHeadSnippet}
${out}`;
  }
  if (/<\/body>/i.test(out)) {
    out = out.replace(/<\/body>/i, `${swSnippet}
</body>`);
  } else {
    out = `${out}
${swSnippet}`;
  }
  return out;
}
function isValidBuildId(buildId) {
  return /^[a-z0-9][a-z0-9-]{2,60}$/.test(buildId);
}
function getExpressBuildDir(buildId) {
  if (!isValidBuildId(buildId)) return null;
  const dir = import_node_path.default.resolve(BUILDS_ROOT, buildId);
  if (!dir.startsWith(BUILDS_ROOT + import_node_path.default.sep)) return null;
  if (!import_node_fs.default.existsSync(dir)) return null;
  return dir;
}
function readExpressBuildMeta(buildId) {
  const dir = getExpressBuildDir(buildId);
  if (!dir) return null;
  const metaPath = import_node_path.default.join(dir, "meta.json");
  if (!import_node_fs.default.existsSync(metaPath)) return null;
  try {
    return JSON.parse(import_node_fs.default.readFileSync(metaPath, "utf8"));
  } catch {
    return null;
  }
}
async function buildExpressPwaZipBuffer(buildId) {
  const dir = getExpressBuildDir(buildId);
  if (!dir) return null;
  const meta = readExpressBuildMeta(buildId);
  const title = meta?.title || "Mi App WXDIV";
  const zip = new import_jszip2.default();
  const files = [
    "index.html",
    "manifest.webmanifest",
    "sw.js",
    "icon-192.png",
    "icon-512.png",
    "icon-maskable-512.png"
  ];
  for (const name of files) {
    const filePath = import_node_path.default.join(dir, name);
    if (import_node_fs.default.existsSync(filePath)) {
      zip.file(name, import_node_fs.default.readFileSync(filePath));
    }
  }
  if (!import_node_fs.default.existsSync(import_node_path.default.join(dir, "icon-maskable-512.png")) && import_node_fs.default.existsSync(import_node_path.default.join(dir, "icon-512.png"))) {
    zip.file("icon-maskable-512.png", import_node_fs.default.readFileSync(import_node_path.default.join(dir, "icon-512.png")));
  }
  zip.file(
    "LEEME_PUBLICAR_Y_APK.txt",
    `${title} - Paquete Web & App Movil (Sin secretos ni cuentas requeridas)
==========================================================================

OPCION A: PUBLICAR GRATIS ARRASTRANDO ESTA CARPETA (30 SEGUNDOS)
1. Descomprime este archivo ZIP en una carpeta.
2. Abre https://app.netlify.com/drop (o Cloudflare Pages / cualquier hosting web).
3. Arrastra la carpeta descomprimida dentro de la pagina.
4. Obtendras un enlace HTTPS publico al instante para abrirlo e instalarlo en Android/iPhone.

OPCION B: CREAR UN APK / AAB PARA ANDROID SIN SECRETOS NI GITHUB
1. Publica tu carpeta siguiendo la Opcion A para obtener tu enlace HTTPS.
2. Entra en https://www.pwabuilder.com e introduce ese enlace HTTPS.
3. Haz clic en "Package for Stores" > Android para descargar tu paquete APK/AAB listo para Android.
`
  );
  return zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 }
  });
}
async function compileExpressCloudApp(input) {
  if (!input?.htmlContent || typeof input.htmlContent !== "string") {
    throw new Error("Falta el contenido del proyecto para compilar.");
  }
  ensureBuildsRoot();
  const cleanTitle = (input.title || "Mi Idea WXDIV").trim().slice(0, 60) || "Mi Idea WXDIV";
  const shortCode = import_node_crypto2.default.randomBytes(2).toString("hex");
  const buildId = `${slugifyTitle(cleanTitle)}-${shortCode}`;
  const buildDir = import_node_path.default.join(BUILDS_ROOT, buildId);
  import_node_fs.default.mkdirSync(buildDir, { recursive: true });
  const orientation = input.orientation === "landscape" || input.orientation === "portrait" ? input.orientation : "sensor";
  const projectType = input.projectType === "web" ? "web" : "game";
  const hostedHtml = injectPwaIntoHtml(input.htmlContent, cleanTitle);
  const offlineHtml = input.htmlContent;
  const manifestOrientation = orientation === "landscape" ? "landscape" : orientation === "portrait" ? "portrait" : "any";
  const shortName = cleanTitle.slice(0, 12).trim() || "MiApp";
  const manifest = {
    id: "./",
    name: cleanTitle,
    short_name: shortName,
    description: `${cleanTitle} \u2014 Creado en WXDIV Studio`,
    start_url: "./",
    scope: "./",
    display: "standalone",
    orientation: manifestOrientation,
    background_color: "#0b1222",
    theme_color: "#7C2D48",
    icons: [
      {
        src: "./icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any"
      },
      {
        src: "./icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any"
      },
      {
        src: "./icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable"
      }
    ]
  };
  const swJs = `const CACHE_NAME = "wxdiv-cloud-${buildId}-v1";
const ASSETS = [
  "./",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png"
];

self.addEventListener("install", function(event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      return cache.addAll(ASSETS);
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.filter(function(k) { return k !== CACHE_NAME; }).map(function(k) { return caches.delete(k); })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", function(event) {
  if (event.request.method !== "GET") return;
  try {
    var reqUrl = new URL(event.request.url);
    if (reqUrl.origin !== self.location.origin) return;
  } catch (e) {
    return;
  }
  event.respondWith(
    caches.match(event.request).then(function(cached) {
      if (cached) return cached;
      return fetch(event.request).then(function(networkRes) {
        return networkRes;
      }).catch(function() {
        if (event.request.mode === "navigate") {
          return caches.match("./");
        }
        return cached;
      });
    })
  );
});
`;
  const icon192Buf = Buffer.from(input.icon192Base64 || FALLBACK_PNG_BASE64, "base64");
  const icon512Buf = Buffer.from(
    input.icon512Base64 || input.icon192Base64 || FALLBACK_PNG_BASE64,
    "base64"
  );
  const iconMask512Buf = Buffer.from(
    input.iconMaskable512Base64 || input.icon512Base64 || input.icon192Base64 || FALLBACK_PNG_BASE64,
    "base64"
  );
  import_node_fs.default.writeFileSync(import_node_path.default.join(buildDir, "index.html"), hostedHtml, "utf8");
  import_node_fs.default.writeFileSync(import_node_path.default.join(buildDir, "offline.html"), offlineHtml, "utf8");
  import_node_fs.default.writeFileSync(
    import_node_path.default.join(buildDir, "manifest.webmanifest"),
    JSON.stringify(manifest, null, 2),
    "utf8"
  );
  import_node_fs.default.writeFileSync(import_node_path.default.join(buildDir, "sw.js"), swJs, "utf8");
  import_node_fs.default.writeFileSync(import_node_path.default.join(buildDir, "icon-192.png"), icon192Buf);
  import_node_fs.default.writeFileSync(import_node_path.default.join(buildDir, "icon-512.png"), icon512Buf);
  import_node_fs.default.writeFileSync(import_node_path.default.join(buildDir, "icon-maskable-512.png"), iconMask512Buf);
  const sha256 = import_node_crypto2.default.createHash("sha256").update(hostedHtml, "utf8").digest("hex");
  const sizeBytes = Buffer.byteLength(hostedHtml, "utf8");
  const createdAt = (/* @__PURE__ */ new Date()).toISOString();
  const meta = {
    buildId,
    title: cleanTitle,
    projectType,
    orientation,
    createdAt,
    sizeBytes,
    sha256
  };
  import_node_fs.default.writeFileSync(import_node_path.default.join(buildDir, "meta.json"), JSON.stringify(meta, null, 2), "utf8");
  return {
    buildId,
    title: cleanTitle,
    relativeUrl: `/p/${buildId}/`,
    downloadHtmlUrl: `/p/${buildId}/download-html`,
    pwaBundleUrl: `/p/${buildId}/pwa-bundle.zip`,
    apkDownloadUrl: null,
    apkAvailable: false,
    sizeKb: Math.max(1, Math.round(sizeBytes / 1024)),
    sha256Short: sha256.slice(0, 12),
    createdAt
  };
}

// src/server/hermesDiskAgent.ts
var import_node_fs2 = __toESM(require("node:fs"), 1);
var import_promises = __toESM(require("node:fs/promises"), 1);
var import_node_path2 = __toESM(require("node:path"), 1);
var import_jszip3 = __toESM(require("jszip"), 1);
var import_genai = require("@google/genai");

// src/server/mediaSynthesisEngine.ts
var import_node_zlib = __toESM(require("node:zlib"), 1);
function slugifyName(input, fallback) {
  const cleaned = (input || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
  return cleaned || fallback;
}
function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function makeRng(seed) {
  let s = seed || 123456789;
  return () => {
    s = s + 1831565813 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}
function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  if (clean.length < 6) return [128, 128, 128];
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0
  ];
}
function lerpRgb(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    clampByte(a[0] + (b[0] - a[0]) * k),
    clampByte(a[1] + (b[1] - a[1]) * k),
    clampByte(a[2] + (b[2] - a[2]) * k)
  ];
}
function hash2d(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = n ^ n >>> 13 | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
}
function valueNoise2d(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const v00 = hash2d(ix, iy, seed);
  const v10 = hash2d(ix + 1, iy, seed);
  const v01 = hash2d(ix, iy + 1, seed);
  const v11 = hash2d(ix + 1, iy + 1, seed);
  const nx0 = v00 + (v10 - v00) * ux;
  const nx1 = v01 + (v11 - v01) * ux;
  return nx0 + (nx1 - nx0) * uy;
}
function fbm2d(x, y, seed, octaves = 4) {
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2d(x * freq, y * freq, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / (norm || 1);
}
var CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(buf) {
  let c = 4294967295;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 255] ^ c >>> 8;
  }
  return (c ^ 4294967295) >>> 0;
}
function makePngChunk(type, data) {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}
function encodeRgbaToPngBuffer(width, height, rgba) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4;
      const dst = rowStart + 1 + x * 4;
      raw[dst] = rgba[src];
      raw[dst + 1] = rgba[src + 1];
      raw[dst + 2] = rgba[src + 2];
      raw[dst + 3] = rgba[src + 3];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const compressed = import_node_zlib.default.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", compressed),
    makePngChunk("IEND", Buffer.alloc(0))
  ]);
}
function normalizeHexStop(hex) {
  if (typeof hex !== "string") return null;
  const cleaned = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [, r, g, b] = cleaned;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}
function buildFivePaletteStops(aiPalette, fallback) {
  const valid = (aiPalette || []).map(normalizeHexStop).filter((x) => Boolean(x));
  if (valid.length >= 5) return [valid[0], valid[1], valid[2], valid[3], valid[4]];
  if (valid.length === 4) return [valid[0], valid[1], valid[2], valid[3], fallback[4]];
  if (valid.length === 3) return [valid[0], valid[1], valid[2], fallback[3], fallback[4]];
  return fallback;
}
function analyzeMapPrompt(prompt, explicitStyle, aiPlan) {
  const p = prompt.toLowerCase();
  const isCyber = /cyber|neon|synth|matrix|hack|crypto|trading|laser|robot|futur|circuito|pcb|tech/.test(p);
  const isFire = /lava|fuego|fire|volcan|infierno|dragon|magma|boss|plasma/.test(p);
  const isForest = /bosque|forest|selva|verde|tree|arbol|campo|hierba|musgo|hoja|foliage|isla|island|terrain|mapa|terreno/.test(p);
  const isOcean = /mar|agua|ocean|water|playa|ice|hielo|nieve|snow/.test(p);
  const isGold = /oro|moneda|coin|tesoro|gem|gema|bitcoin|btc|cristal|crystal|diamante/.test(p);
  const isSpace = /nave|ship|espacio|space|galaxia|estrella|planeta|cosmos|cohete|nebul/.test(p);
  const isCastle = /castillo|dungeon|mazmorra|piedra|muro|wall|brick|ladrillo|torre|metal|piso|suelo/.test(p);
  const isWood = /madera|wood|tabla|plank|barco|roble|puerta/.test(p);
  const isHero = /guerrero|hero|personaje|knight|ninja|alien|enemigo|monster|sprite/.test(p);
  let paletteHex = [
    "#0f172a",
    "#1e3a8a",
    "#38bdf8",
    "#f59e0b",
    "#f8fafc"
  ];
  if (isCyber) {
    paletteHex = ["#090514", "#3b0764", "#db2777", "#22d3ee", "#f8fafc"];
  } else if (isFire) {
    paletteHex = ["#1c0707", "#7f1d1d", "#ea580c", "#facc15", "#fffbeb"];
  } else if (isForest) {
    paletteHex = ["#0b2517", "#14532d", "#22c55e", "#84cc16", "#fde047"];
  } else if (isOcean) {
    paletteHex = ["#082f49", "#0369a1", "#06b6d4", "#67e8f9", "#f0f9ff"];
  } else if (isGold) {
    paletteHex = ["#2e1a05", "#92400e", "#d97706", "#facc15", "#fef9c3"];
  } else if (isWood) {
    paletteHex = ["#241409", "#5c3317", "#8b5a2b", "#c68b59", "#f3d5b5"];
  } else if (isCastle) {
    paletteHex = ["#18181b", "#3f3f46", "#71717a", "#a1a1aa", "#e4e4e7"];
  }
  paletteHex = buildFivePaletteStops(aiPlan?.palette, paletteHex);
  let subject = "planet_nebula";
  let defaultStyle = explicitStyle || aiPlan?.style || "tilemap";
  let motif = aiPlan?.motif && aiPlan.motif !== "auto" ? aiPlan.motif : "auto";
  if (isSpace) {
    subject = /nebul|planeta|cosmos|galaxia|textur/.test(p) ? "planet_nebula" : "spaceship";
    defaultStyle = explicitStyle || aiPlan?.style || (subject === "spaceship" ? "sprite" : "tilemap");
    if (motif === "auto") motif = subject === "spaceship" ? "retro_ship" : "plasma_nebula";
  } else if (isHero) {
    subject = "character";
    defaultStyle = explicitStyle || aiPlan?.style || "sprite";
  } else if (isGold) {
    subject = /cristal|crystal|gema|mineral|textur/.test(p) ? "cyber_grid" : "coin";
    defaultStyle = explicitStyle || aiPlan?.style || (subject === "coin" ? "sprite" : "tilemap");
    if (motif === "auto") motif = "crystal_ore";
  } else if (isWood) {
    subject = "castle";
    defaultStyle = explicitStyle || aiPlan?.style || "tilemap";
    if (motif === "auto") motif = "wood_plank";
  } else if (isCastle) {
    subject = isForest ? "forest_map" : "castle";
    defaultStyle = explicitStyle || aiPlan?.style || "tilemap";
    if (motif === "auto") motif = "stone_brick";
  } else if (isCyber) {
    subject = "cyber_grid";
    defaultStyle = explicitStyle || aiPlan?.style || (/textur|panel|suelo|piso|circuito/.test(p) ? "tilemap" : "backdrop");
    if (motif === "auto") motif = "cyber_circuit";
  } else if (isFire) {
    subject = "lava_dungeon";
    defaultStyle = explicitStyle || aiPlan?.style || "tilemap";
    if (motif === "auto") motif = "plasma_nebula";
  } else if (isForest) {
    subject = "forest_map";
    defaultStyle = explicitStyle || aiPlan?.style || (/hoja|musgo|cesped|hierba|textur/.test(p) ? "tilemap" : "heightmap");
    if (motif === "auto") motif = /hoja|musgo|cesped|hierba/.test(p) ? "organic_foliage" : "terrain_island";
  } else if (isOcean) {
    subject = "ocean_island";
    defaultStyle = explicitStyle || aiPlan?.style || "heightmap";
    if (motif === "auto") motif = "terrain_island";
  }
  if (/sprite|personaje|icono|item/.test(p) && !explicitStyle) {
    defaultStyle = "sprite";
  } else if (/height|elevacion|relieve|terreno|topograf/.test(p) && !explicitStyle) {
    defaultStyle = "heightmap";
  } else if (/textur|tile|piso|suelo|pared|muro|seamless/.test(p) && !explicitStyle) {
    defaultStyle = "tilemap";
  }
  return { paletteHex, subject, defaultStyle, motif };
}
function build256Palette(stops, seed) {
  const c0 = hexToRgb(stops[0]);
  const c1 = hexToRgb(stops[1]);
  const c2 = hexToRgb(stops[2]);
  const c3 = hexToRgb(stops[3]);
  const c4 = hexToRgb(stops[4]);
  const hexList = ["#00000000"];
  const rgbList = [[0, 0, 0]];
  for (let i = 1; i < 192; i++) {
    const t = (i - 1) / 190;
    let rgb;
    if (t < 0.25) rgb = lerpRgb(c0, c1, t / 0.25);
    else if (t < 0.5) rgb = lerpRgb(c1, c2, (t - 0.25) / 0.25);
    else if (t < 0.78) rgb = lerpRgb(c2, c3, (t - 0.5) / 0.28);
    else rgb = lerpRgb(c3, c4, (t - 0.78) / 0.22);
    rgbList.push(rgb);
    hexList.push(
      `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`
    );
  }
  const levels = [24, 96, 176, 248];
  const jitter = seed % 7 - 3;
  for (let r = 0; r < 4; r++) {
    for (let g = 0; g < 4; g++) {
      for (let b = 0; b < 4; b++) {
        const rgb = [
          clampByte(levels[r] + jitter),
          clampByte(levels[g]),
          clampByte(levels[b] - jitter)
        ];
        rgbList.push(rgb);
        hexList.push(
          `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`
        );
      }
    }
  }
  return { hexList: hexList.slice(0, 256), rgbList: rgbList.slice(0, 256) };
}
function findNearestPaletteIndex(r, g, b, rgbList) {
  let bestIdx = 1;
  let bestDist = Infinity;
  for (let i = 1; i < rgbList.length; i++) {
    const pr = rgbList[i][0];
    const pg = rgbList[i][1];
    const pb = rgbList[i][2];
    const dr = r - pr;
    const dg = g - pg;
    const db = b - pb;
    const dist = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
      if (dist < 4) break;
    }
  }
  return bestIdx;
}
function quantizeRgbaFloydSteinberg(width, height, rgba, rgbList) {
  const work = new Float32Array(rgba.length);
  for (let i = 0; i < rgba.length; i++) work[i] = rgba[i];
  const indices = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pIdx = y * width + x;
      const base = pIdx * 4;
      const alpha = rgba[base + 3];
      if (alpha < 36) {
        indices[pIdx] = 0;
        continue;
      }
      const oldR = clampByte(work[base]);
      const oldG = clampByte(work[base + 1]);
      const oldB = clampByte(work[base + 2]);
      const palIdx = findNearestPaletteIndex(oldR, oldG, oldB, rgbList);
      indices[pIdx] = palIdx;
      const [newR, newG, newB] = rgbList[palIdx];
      const errR = (oldR - newR) * 0.65;
      const errG = (oldG - newG) * 0.65;
      const errB = (oldB - newB) * 0.65;
      const distribute = (nx, ny, weight) => {
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) return;
        const nBase = (ny * width + nx) * 4;
        if (rgba[nBase + 3] < 36) return;
        work[nBase] += errR * weight;
        work[nBase + 1] += errG * weight;
        work[nBase + 2] += errB * weight;
      };
      distribute(x + 1, y, 7 / 16);
      distribute(x - 1, y + 1, 3 / 16);
      distribute(x, y + 1, 5 / 16);
      distribute(x + 1, y + 1, 1 / 16);
    }
  }
  return indices;
}
function encodeDivMapBinaryFromIndices(width, height, code, name, rgbList, indices) {
  const cx = Math.floor(width / 2);
  const cy = Math.floor(height / 2);
  const cpoints = [
    { x: cx, y: cy },
    { x: cx, y: 0 }
  ];
  const totalSize = 7 + 2 + 2 + 2 + 32 + 768 + 2 + cpoints.length * 4 + width * height;
  const buf = Buffer.alloc(totalSize);
  buf.set([109, 97, 112, 26, 13, 10, 0], 0);
  let offset = 7;
  buf.writeUInt16LE(width, offset);
  offset += 2;
  buf.writeUInt16LE(height, offset);
  offset += 2;
  buf.writeUInt16LE(Math.max(1, code & 65535), offset);
  offset += 2;
  const desc = Buffer.from((name || "mapa_hermes").slice(0, 31), "utf8");
  desc.copy(buf, offset);
  offset += 32;
  for (let i = 0; i < 256; i++) {
    const rgb = rgbList[i] || [0, 0, 0];
    buf[offset++] = Math.min(63, Math.floor(rgb[0] / 4));
    buf[offset++] = Math.min(63, Math.floor(rgb[1] / 4));
    buf[offset++] = Math.min(63, Math.floor(rgb[2] / 4));
  }
  buf.writeUInt16LE(cpoints.length, offset);
  offset += 2;
  for (const cp of cpoints) {
    buf.writeUInt16LE(cp.x, offset);
    offset += 2;
    buf.writeUInt16LE(cp.y, offset);
    offset += 2;
  }
  Buffer.from(indices).copy(buf, offset);
  return buf;
}
function synthesizeDivMapFromPrompt(options) {
  const prompt = (options.prompt || "mapa aventura pixel art").trim();
  const width = Math.max(32, Math.min(320, Math.round(options.width || 256)));
  const height = Math.max(32, Math.min(240, Math.round(options.height || 256)));
  const seed = hashSeed(prompt);
  const theme = analyzeMapPrompt(prompt, options.style, options.aiPlan);
  const style = options.style || theme.defaultStyle;
  const name = (options.name || slugifyName(prompt, "mapa_hermes")).slice(0, 31);
  const slug = slugifyName(name, "mapa_hermes");
  const { hexList, rgbList } = build256Palette(theme.paletteHex, seed);
  const rgba = new Uint8Array(width * height * 4);
  const stopsRgb = theme.paletteHex.map(hexToRgb);
  const sampleGradient = (t) => {
    const k = Math.max(0, Math.min(1, t));
    if (k < 0.25) return lerpRgb(stopsRgb[0], stopsRgb[1], k / 0.25);
    if (k < 0.52) return lerpRgb(stopsRgb[1], stopsRgb[2], (k - 0.25) / 0.27);
    if (k < 0.8) return lerpRgb(stopsRgb[2], stopsRgb[3], (k - 0.52) / 0.28);
    return lerpRgb(stopsRgb[3], stopsRgb[4], (k - 0.8) / 0.2);
  };
  for (let y = 0; y < height; y++) {
    const ny = y / height;
    const cy = (y - height / 2) / (height / 2);
    for (let x = 0; x < width; x++) {
      const nx = x / width;
      const cx = (x - width / 2) / (width / 2);
      const dst = (y * width + x) * 4;
      let rgb = [0, 0, 0];
      let alpha = 255;
      if (style === "sprite") {
        const symX = Math.abs(cx);
        const rad = Math.hypot(cx, cy);
        const n = fbm2d(symX * 5 + 3, cy * 5 + 3, seed, 3);
        if (theme.subject === "spaceship" || theme.motif === "retro_ship") {
          const wingDist = Math.abs(cy - 0.22) + symX * 0.72;
          const hull = symX < 0.28 - cy * 0.14 && cy > -0.78 && cy < 0.58;
          const wings = wingDist < 0.62 && cy > -0.15 && cy < 0.6;
          const thruster = symX < 0.18 && cy >= 0.55 && cy < 0.85;
          const cockpit = symX < 0.12 && cy > -0.45 && cy < -0.05;
          if (!hull && !wings && !thruster) {
            alpha = 0;
          } else if (thruster) {
            rgb = lerpRgb([249, 115, 22], [254, 240, 138], 1 - (cy - 0.55) / 0.3);
          } else if (cockpit) {
            rgb = [103, 232, 249];
          } else {
            const shade = clampByte((1 - symX * 0.85) * 0.75 + n * 0.25);
            rgb = sampleGradient(0.3 + shade * 0.65);
          }
        } else if (theme.subject === "coin") {
          if (rad > 0.78) {
            alpha = 0;
          } else if (rad > 0.68) {
            rgb = stopsRgb[1];
          } else {
            const rim = rad > 0.55 && rad < 0.63;
            const shine = clampByte(1 - Math.hypot(cx + 0.24, cy + 0.24));
            rgb = rim ? stopsRgb[2] : sampleGradient(0.45 + shine * 0.5 + n * 0.1);
          }
        } else {
          const head = Math.hypot(symX, cy + 0.36) < 0.34;
          const torso = symX < 0.38 && cy >= -0.12 && cy < 0.52;
          const legs = symX > 0.08 && symX < 0.34 && cy >= 0.48 && cy < 0.82;
          const eyes = symX > 0.09 && symX < 0.2 && cy > -0.42 && cy < -0.28;
          if (!head && !torso && !legs) {
            alpha = 0;
          } else if (eyes) {
            rgb = stopsRgb[4];
          } else {
            const lit = Math.max(0, 0.55 - cy * 0.25 - symX * 0.3 + n * 0.25);
            rgb = sampleGradient(lit);
          }
        }
      } else if (style === "backdrop" || theme.subject === "cyber_grid" && theme.motif !== "cyber_circuit") {
        const horizon = 0.46;
        if (ny < horizon) {
          const skyT = ny / horizon;
          rgb = lerpRgb(stopsRgb[0], stopsRgb[1], skyT);
          const sunDist = Math.hypot(cx, (ny - 0.31) * 2.1);
          if (sunDist < 0.36) {
            const scan = Math.sin(ny * 120) > -0.35 || ny < 0.26;
            if (scan) rgb = lerpRgb(stopsRgb[3], stopsRgb[2], (ny - 0.14) * 3.5);
          } else if (hash2d(x, y, seed) > 0.992) {
            rgb = stopsRgb[4];
          }
        } else {
          const persp = Math.max(0.05, ny - horizon);
          const gx = Math.abs(cx / (persp * 2.2) * 8 % 1);
          const gy = Math.abs(1 / persp * 1.4 % 1);
          const gridLine = gx < 0.07 || gx > 0.93 || gy < 0.09;
          const floorBase = lerpRgb(stopsRgb[0], stopsRgb[1], persp * 1.4);
          rgb = gridLine ? stopsRgb[3] : floorBase;
        }
      } else if (style === "heightmap" || theme.motif === "terrain_island") {
        const radialFalloff = Math.max(0, 1 - Math.hypot(cx, cy) * 0.85);
        const h1 = fbm2d(nx * 5.2, ny * 5.2, seed, 5);
        const h2 = fbm2d(nx * 5.2 + 0.02, ny * 5.2 + 0.02, seed, 5);
        const elev = h1 * 0.72 + radialFalloff * 0.42;
        const slope = (h1 - h2) * 3.5;
        if (elev < 0.42) {
          rgb = lerpRgb(hexToRgb("#082f49"), hexToRgb("#0ea5e9"), elev / 0.42);
        } else if (elev < 0.49) {
          rgb = lerpRgb(hexToRgb("#d97706"), hexToRgb("#fde68a"), (elev - 0.42) / 0.07);
        } else {
          const base = sampleGradient(Math.min(1, (elev - 0.45) * 1.45));
          rgb = [
            clampByte(base[0] + slope * 85),
            clampByte(base[1] + slope * 85),
            clampByte(base[2] + slope * 85)
          ];
        }
      } else {
        const sx = Math.sin(nx * Math.PI * 2);
        const cxp = Math.cos(nx * Math.PI * 2);
        const sy = Math.sin(ny * Math.PI * 2);
        const cyp = Math.cos(ny * Math.PI * 2);
        const n = fbm2d((sx + 1.5) * 2.4 + cyp * 0.8, (sy + 1.5) * 2.4 + cxp * 0.8, seed, 4);
        const ridge = 1 - Math.abs(fbm2d(nx * 8, ny * 8, seed + 51, 3) * 2 - 1);
        let intensity = n * 0.65 + ridge * 0.35;
        if (theme.motif === "stone_brick" || theme.subject === "castle") {
          const brickH = Math.max(12, Math.floor(height / 8));
          const brickW = Math.max(24, Math.floor(width / 4));
          const row = Math.floor(y / brickH);
          const colOffset = row % 2 * Math.floor(brickW / 2);
          const ly = y % brickH;
          const lx = (x + colOffset) % brickW;
          const mortar = ly <= 1 || lx <= 1;
          const bevel = ly === 2 || lx === 2 ? 0.16 : ly === brickH - 1 || lx === brickW - 1 ? -0.14 : 0;
          intensity = mortar ? 0.08 + n * 0.08 : Math.min(0.98, Math.max(0.18, 0.36 + n * 0.48 + bevel));
        } else if (theme.motif === "cyber_circuit") {
          const cell = 16;
          const gx = Math.floor(x / cell);
          const gy = Math.floor(y / cell);
          const lx = x % cell;
          const ly = y % cell;
          const cellHash = hash2d(gx % 8, gy % 8, seed);
          const traceH = cellHash > 0.45 && (ly === 4 || ly === 12);
          const traceV = cellHash <= 0.65 && (lx === 4 || lx === 12);
          const pad = Math.hypot(lx - 8, ly - 8) < 2.6 && cellHash > 0.72;
          intensity = pad ? 0.96 : traceH || traceV ? 0.78 : 0.1 + n * 0.18;
        } else if (theme.motif === "wood_plank") {
          const plankH = Math.max(14, Math.floor(height / 6));
          const seam = y % plankH <= 1 || (x + Math.floor(y / plankH) * 43) % Math.max(48, Math.floor(width / 2)) <= 1;
          const grain = fbm2d(nx * 2.2, ny * 18 + n * 1.4, seed + 17, 4);
          intensity = seam ? 0.07 : 0.28 + grain * 0.62;
        } else if (theme.motif === "crystal_ore") {
          const warp = fbm2d(nx * 4.5, ny * 4.5, seed + 19, 3);
          const facet = Math.abs(Math.sin((nx * 6 + warp * 2) * Math.PI) * Math.cos((ny * 6 - warp * 2) * Math.PI));
          intensity = Math.min(1, 0.22 + facet * 0.78);
        } else if (theme.motif === "organic_foliage") {
          const canopy = fbm2d(nx * 10, ny * 10, seed + 77, 4);
          const speckle = hash2d(Math.floor(x / 3), Math.floor(y / 3), seed + 91) > 0.82 ? 0.22 : 0;
          intensity = Math.min(1, 0.2 + canopy * 0.65 + speckle);
        } else if (theme.motif === "plasma_nebula") {
          const w1 = fbm2d(nx * 4 + n * 1.6, ny * 4 - n * 1.6, seed + 33, 4);
          const star = hash2d(x, y, seed + 12) > 0.995 ? 0.35 : 0;
          intensity = Math.min(1, 0.18 + w1 * 0.68 + star);
        }
        rgb = sampleGradient(intensity);
      }
      rgba[dst] = rgb[0];
      rgba[dst + 1] = rgb[1];
      rgba[dst + 2] = rgb[2];
      rgba[dst + 3] = alpha;
    }
  }
  const indices = quantizeRgbaFloydSteinberg(width, height, rgba, rgbList);
  const mapBuffer = encodeDivMapBinaryFromIndices(
    width,
    height,
    options.code || 1,
    name,
    rgbList,
    indices
  );
  const pngBuffer = encodeRgbaToPngBuffer(width, height, rgba);
  return {
    name,
    slug,
    width,
    height,
    style,
    palette: hexList,
    mapBuffer,
    pngBuffer,
    summary: `Imagen .MAP (${width}x${height}, modo ${style}, paleta 256 colores con dithering Floyd-Steinberg) generada desde "${prompt}".`
  };
}
var SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  pentatonic: [0, 3, 5, 7, 10, 12, 15],
  major: [0, 2, 4, 5, 7, 9, 11]
};
function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}
function oscSample(type, phase) {
  const p = phase - Math.floor(phase);
  if (type === "sine") return Math.sin(p * Math.PI * 2);
  if (type === "square") return p < 0.5 ? 0.85 : -0.85;
  if (type === "saw") return 2 * p - 1;
  return 4 * Math.abs(p - 0.5) - 1;
}
function synthesizeMusicWavFromPrompt(options) {
  const prompt = (options.prompt || "musica retro arcade").trim();
  const p = prompt.toLowerCase();
  const seed = hashSeed(prompt);
  const rng = makeRng(seed);
  let genre = "Synthwave Retro";
  let scaleName = "minor";
  let defaultBpm = 118;
  let leadWave = "saw";
  let rootMidi = 57;
  if (/8bit|chiptune|arcade|retro|div|pixel/.test(p)) {
    genre = "Chiptune 8-Bit";
    scaleName = "major";
    defaultBpm = 136;
    leadWave = "square";
    rootMidi = 60;
  } else if (/boss|batalla|accion|metal|rock|combat|epico|epic/.test(p)) {
    genre = "Boss Action";
    scaleName = "phrygian";
    defaultBpm = 142;
    leadWave = "saw";
    rootMidi = 52;
  } else if (/ambient|chill|lo-fi|lofi|relax|espacio|espacial|bosque|calma/.test(p)) {
    genre = "Ambient Espacial";
    scaleName = "dorian";
    defaultBpm = 88;
    leadWave = "sine";
    rootMidi = 55;
  } else if (/orquest|cinetic|aventura|fantasia/.test(p)) {
    genre = "Aventura Mel\xF3dica";
    scaleName = "pentatonic";
    defaultBpm = 108;
    leadWave = "tri";
    rootMidi = 57;
  }
  const plan = options.aiPlan;
  if (plan?.scaleName && SCALES[plan.scaleName]) scaleName = plan.scaleName;
  if (plan?.genre && plan.genre.trim()) genre = plan.genre.trim().slice(0, 36);
  if (plan?.leadWave && ["sine", "square", "saw", "tri"].includes(plan.leadWave)) {
    leadWave = plan.leadWave;
  }
  if (typeof plan?.rootMidi === "number" && Number.isFinite(plan.rootMidi)) {
    rootMidi = Math.max(40, Math.min(72, Math.round(plan.rootMidi)));
  }
  const bpm = Math.max(70, Math.min(175, Math.round(options.bpm || plan?.bpm || defaultBpm)));
  const durationSec = Math.max(6, Math.min(28, Math.round(options.durationSec || 12)));
  const sampleRate = 22050;
  const totalSamples = durationSec * sampleRate;
  const scale = SCALES[scaleName] || SCALES.minor;
  const stepSec = 60 / bpm / 2;
  const totalSteps = Math.ceil(durationSec / stepSec);
  const chordRoots = Array.isArray(plan?.chordRoots) && plan.chordRoots.length >= 2 ? plan.chordRoots.slice(0, 8).map((n) => Math.abs(Math.round(Number(n) || 0)) % scale.length) : [0, 3, 4, 2];
  const aiMelody = Array.isArray(plan?.melodyPattern) && plan.melodyPattern.length >= 4 ? plan.melodyPattern.slice(0, 32).map((n) => Math.round(Number(n))) : null;
  const leadNotes = [];
  const bassNotes = [];
  for (let s = 0; s < totalSteps; s++) {
    const bar = Math.floor(s / 8) % chordRoots.length;
    const degreeBase = chordRoots[bar];
    bassNotes.push(rootMidi - 12 + scale[degreeBase % scale.length]);
    if (aiMelody) {
      const mVal = aiMelody[s % aiMelody.length];
      if (!Number.isFinite(mVal) || mVal < 0) {
        leadNotes.push(-1);
      } else {
        const oct = Math.floor(mVal / scale.length) * 12;
        const deg = (degreeBase + mVal % scale.length) % scale.length;
        leadNotes.push(rootMidi + 12 + scale[deg] + Math.min(12, oct));
      }
    } else {
      const rest = rng() < 0.16;
      if (rest) {
        leadNotes.push(-1);
      } else {
        const deg = (degreeBase + Math.floor(rng() * 5)) % scale.length;
        const octaveBoost = rng() > 0.72 ? 12 : 0;
        leadNotes.push(rootMidi + 12 + scale[deg] + octaveBoost);
      }
    }
  }
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);
  const stepSamples = Math.floor(stepSec * sampleRate);
  let leadPhase = 0;
  let arpPhase = 0;
  let bassPhase = 0;
  for (let s = 0; s < totalSteps; s++) {
    const startIdx = s * stepSamples;
    const endIdx = Math.min(totalSamples, startIdx + stepSamples);
    const bar = Math.floor(s / 8) % chordRoots.length;
    const degBase = chordRoots[bar];
    const arpDegree = (degBase + s % 3 * 2) % scale.length;
    const arpFreq = midiToFreq(rootMidi + scale[arpDegree]);
    const bassFreq = midiToFreq(bassNotes[s]);
    const leadMidi = leadNotes[s];
    const leadFreq = leadMidi > 0 ? midiToFreq(leadMidi) : 0;
    const isKick = s % 4 === 0;
    const isSnare = s % 4 === 2;
    const isHat = s % 2 === 1;
    for (let i = startIdx; i < endIdx; i++) {
      const localT = (i - startIdx) / stepSamples;
      const env = Math.min(1, localT * 14) * Math.exp(-localT * 3.1);
      const bassEnv = Math.min(1, localT * 18) * Math.exp(-localT * 2.2);
      let lVal = 0;
      let rVal = 0;
      bassPhase += bassFreq / sampleRate;
      const bassSample = oscSample("tri", bassPhase) * 0.28 * bassEnv;
      lVal += bassSample;
      rVal += bassSample;
      arpPhase += arpFreq / sampleRate;
      const arpEnv = Math.exp(-localT * 4.5);
      const arpSample = oscSample("sine", arpPhase) * 0.16 * arpEnv;
      lVal += arpSample * (s % 2 === 0 ? 1.15 : 0.7);
      rVal += arpSample * (s % 2 === 0 ? 0.7 : 1.15);
      if (leadFreq > 0) {
        leadPhase += leadFreq / sampleRate;
        const leadSample = oscSample(leadWave, leadPhase) * 0.24 * env;
        lVal += leadSample * 0.9;
        rVal += leadSample * 1.05;
      }
      if (isKick && localT < 0.45) {
        const kickFreq = 120 * Math.exp(-localT * 18) + 42;
        const kickSample = Math.sin(localT * stepSec * Math.PI * 2 * kickFreq) * Math.exp(-localT * 9) * 0.42;
        lVal += kickSample;
        rVal += kickSample;
      }
      if (isSnare && localT < 0.32) {
        const noise = (rng() * 2 - 1) * Math.exp(-localT * 14) * 0.22;
        lVal += noise;
        rVal += noise;
      }
      if (isHat && localT < 0.15) {
        const hat = (rng() * 2 - 1) * Math.exp(-localT * 26) * 0.08;
        lVal += hat * 1.1;
        rVal += hat * 0.9;
      }
      left[i] = lVal;
      right[i] = rVal;
    }
  }
  const delaySamples = Math.floor(0.18 * sampleRate);
  for (let i = delaySamples; i < totalSamples; i++) {
    left[i] += right[i - delaySamples] * 0.22;
    right[i] += left[i - delaySamples] * 0.22;
  }
  const fadeSamples = Math.floor(sampleRate * 0.6);
  for (let i = 0; i < fadeSamples && i < totalSamples; i++) {
    const idx = totalSamples - 1 - i;
    const gain = i / fadeSamples;
    left[idx] *= gain;
    right[idx] *= gain;
  }
  const dataSize = totalSamples * 4;
  const wavBuffer = Buffer.alloc(44 + dataSize);
  wavBuffer.write("RIFF", 0);
  wavBuffer.writeUInt32LE(36 + dataSize, 4);
  wavBuffer.write("WAVE", 8);
  wavBuffer.write("fmt ", 12);
  wavBuffer.writeUInt32LE(16, 16);
  wavBuffer.writeUInt16LE(1, 20);
  wavBuffer.writeUInt16LE(2, 22);
  wavBuffer.writeUInt32LE(sampleRate, 24);
  wavBuffer.writeUInt32LE(sampleRate * 4, 28);
  wavBuffer.writeUInt16LE(4, 32);
  wavBuffer.writeUInt16LE(16, 34);
  wavBuffer.write("data", 36);
  wavBuffer.writeUInt32LE(dataSize, 40);
  let pos = 44;
  for (let i = 0; i < totalSamples; i++) {
    const l = Math.max(-1, Math.min(1, Math.tanh(left[i])));
    const r = Math.max(-1, Math.min(1, Math.tanh(right[i])));
    wavBuffer.writeInt16LE(Math.round(l * 32767), pos);
    wavBuffer.writeInt16LE(Math.round(r * 32767), pos + 2);
    pos += 4;
  }
  const name = options.name || slugifyName(prompt, "musica_hermes");
  const slug = slugifyName(name, "musica_hermes");
  return {
    name,
    slug,
    durationSec,
    bpm,
    scaleName,
    genre,
    wavBuffer,
    summary: `Pista .WAV (${genre}, ${bpm} BPM, escala ${scaleName}, ${durationSec}s est\xE9reo) sintetizada desde "${prompt}".`
  };
}
function synthesizeVideoSpecFromPrompt(options) {
  const prompt = (options.prompt || "intro espacial retro").trim();
  const p = prompt.toLowerCase();
  const plan = options.aiPlan;
  let sceneType = "space_warp";
  let palette = ["#090d1f", "#1d4ed8", "#38bdf8", "#f8fafc"];
  let bpm = 116;
  if (/cyber|neon|matrix|robot|synth|ciudad/.test(p)) {
    sceneType = "cyber_grid";
    palette = ["#0b0518", "#581c87", "#ec4899", "#22d3ee"];
    bpm = 124;
  } else if (/crypto|trading|quant|bot|mercado|grafic|arb/.test(p)) {
    sceneType = "crypto_pulse";
    palette = ["#071713", "#14532d", "#22c55e", "#facc15"];
    bpm = 120;
  } else if (/arcade|pixel|juego|game|boss|retro|div/.test(p)) {
    sceneType = "retro_arcade";
    palette = ["#180915", "#7c2d48", "#f59e0b", "#fef08a"];
    bpm = 136;
  } else if (/isla|bosque|montana|vuelo|paisaje|mar|ocean/.test(p)) {
    sceneType = "island_flyover";
    palette = ["#082f49", "#0f766e", "#22c55e", "#fef3c7"];
    bpm = 96;
  } else if (/aurora|calma|ambient|onda|musica/.test(p)) {
    sceneType = "aurora_waves";
    palette = ["#050b18", "#1e3a8a", "#2dd4bf", "#a78bfa"];
    bpm = 92;
  }
  if (plan?.sceneType && ["space_warp", "cyber_grid", "retro_arcade", "island_flyover", "crypto_pulse", "aurora_waves"].includes(
    plan.sceneType
  )) {
    sceneType = plan.sceneType;
  }
  const aiHex = (plan?.palette || []).map(normalizeHexStop).filter((x) => Boolean(x));
  if (aiHex.length >= 4) {
    palette = [aiHex[0], aiHex[1], aiHex[2], aiHex[3]];
  }
  if (typeof plan?.bpm === "number" && Number.isFinite(plan.bpm)) {
    bpm = Math.max(70, Math.min(175, Math.round(plan.bpm)));
  }
  const width = Math.max(320, Math.min(720, Math.round(options.width || 480)));
  const height = Math.max(180, Math.min(480, Math.round(options.height || 270)));
  const durationSec = Math.max(4, Math.min(12, Math.round(options.durationSec || 6)));
  const fps = 24;
  const name = options.name || slugifyName(prompt, "video_hermes");
  const slug = slugifyName(name, "video_hermes");
  const poster = synthesizeDivMapFromPrompt({
    prompt,
    name: `${slug}_poster`,
    width: 160,
    height: 90,
    style: sceneType === "cyber_grid" ? "backdrop" : "tilemap",
    aiPlan: plan
  });
  const cleanTitle = (plan?.title || prompt).slice(0, 38).toUpperCase();
  const cleanSubtitle = (plan?.subtitle || `WXDIV \xB7 ${sceneType.replace("_", " ").toUpperCase()} \xB7 ${durationSec}s`).slice(0, 56);
  return {
    name,
    slug,
    prompt,
    sceneType,
    title: cleanTitle,
    subtitle: cleanSubtitle,
    durationSec,
    fps,
    width,
    height,
    palette,
    bpm,
    posterPngBuffer: poster.pngBuffer,
    summary: `Video procedural (${sceneType}, ${width}x${height} @ ${fps}fps, ${durationSec}s) listo para renderizado WebM audiovisual y guardado en repositorio.`
  };
}

// src/server/hermesDiskAgent.ts
var HERMES_WORKSPACE_ROOT = import_node_path2.default.resolve(process.cwd(), "hermes-workspace");
var BLOCKED_SEGMENT_NAMES = /* @__PURE__ */ new Set(["node_modules", ".git", ".env"]);
async function ensureWorkspaceRoot() {
  await import_promises.default.mkdir(HERMES_WORKSPACE_ROOT, { recursive: true });
  return HERMES_WORKSPACE_ROOT;
}
function resolveSafeWorkspacePath(rawRelPath, allowRoot = false) {
  const cleaned = String(rawRelPath ?? "").replace(/\\/g, "/").replace(/^\/+/, "").trim();
  if (cleaned.includes("\0")) {
    throw new Error("Ruta inv\xE1lida: contiene bytes nulos.");
  }
  if (!cleaned) {
    if (allowRoot) return HERMES_WORKSPACE_ROOT;
    throw new Error("Se requiere una ruta relativa v\xE1lida dentro de hermes-workspace.");
  }
  const segments = cleaned.split("/").filter(Boolean);
  if (segments.length === 0) {
    if (allowRoot) return HERMES_WORKSPACE_ROOT;
    throw new Error("Ruta vac\xEDa.");
  }
  for (const seg of segments) {
    if (seg === "." || seg === ".." || seg.startsWith(".") || BLOCKED_SEGMENT_NAMES.has(seg.toLowerCase()) || seg.toLowerCase().startsWith(".env")) {
      throw new Error(`Segmento de ruta bloqueado por seguridad: "${seg}"`);
    }
  }
  const resolved = import_node_path2.default.resolve(HERMES_WORKSPACE_ROOT, ...segments);
  const rootPrefix = HERMES_WORKSPACE_ROOT.endsWith(import_node_path2.default.sep) ? HERMES_WORKSPACE_ROOT : HERMES_WORKSPACE_ROOT + import_node_path2.default.sep;
  if (resolved !== HERMES_WORKSPACE_ROOT && !resolved.startsWith(rootPrefix)) {
    throw new Error("Acceso denegado fuera del directorio de trabajo Hermes.");
  }
  return resolved;
}
function toWorkspaceRelative(absPath) {
  const rel = import_node_path2.default.relative(HERMES_WORKSPACE_ROOT, absPath);
  return rel.replace(/\\/g, "/");
}
function slugifyProject(input, fallback = "mi_proyecto_hermes") {
  const cleaned = (input || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 42);
  return cleaned || fallback;
}
async function listWorkspaceTree(subDir = "") {
  await ensureWorkspaceRoot();
  const baseAbs = subDir ? resolveSafeWorkspacePath(subDir, true) : HERMES_WORKSPACE_ROOT;
  if (!import_node_fs2.default.existsSync(baseAbs)) return [];
  const results = [];
  const walk = async (dirAbs, depth) => {
    if (depth > 8 || results.length >= 400) return;
    const dirents = await import_promises.default.readdir(dirAbs, { withFileTypes: true });
    dirents.sort((a, b) => {
      if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const d of dirents) {
      if (results.length >= 400) break;
      if (d.name.startsWith(".") || BLOCKED_SEGMENT_NAMES.has(d.name.toLowerCase())) continue;
      const full = import_node_path2.default.join(dirAbs, d.name);
      const stat = await import_promises.default.stat(full).catch(() => null);
      if (!stat) continue;
      const rel = toWorkspaceRelative(full);
      if (d.isDirectory()) {
        results.push({
          path: rel,
          name: d.name,
          type: "dir",
          size: 0,
          updatedAt: stat.mtimeMs
        });
        await walk(full, depth + 1);
      } else if (d.isFile()) {
        results.push({
          path: rel,
          name: d.name,
          type: "file",
          size: stat.size,
          updatedAt: stat.mtimeMs
        });
      }
    }
  };
  await walk(baseAbs, 0);
  return results;
}
async function listWorkspaceProjects() {
  await ensureWorkspaceRoot();
  const dirents = await import_promises.default.readdir(HERMES_WORKSPACE_ROOT, { withFileTypes: true });
  const projects = [];
  for (const d of dirents) {
    if (!d.isDirectory() || d.name.startsWith(".") || BLOCKED_SEGMENT_NAMES.has(d.name.toLowerCase())) {
      continue;
    }
    const projAbs = import_node_path2.default.join(HERMES_WORKSPACE_ROOT, d.name);
    const stat = await import_promises.default.stat(projAbs).catch(() => null);
    if (!stat) continue;
    const entries = await listWorkspaceTree(d.name);
    const fileCount = entries.filter((e) => e.type === "file").length;
    const hasIndexHtml = import_node_fs2.default.existsSync(import_node_path2.default.join(projAbs, "index.html")) || import_node_fs2.default.existsSync(import_node_path2.default.join(projAbs, "public", "index.html"));
    const previewUrl = import_node_fs2.default.existsSync(import_node_path2.default.join(projAbs, "index.html")) ? `/hermes-apps/${encodeURIComponent(d.name)}/` : import_node_fs2.default.existsSync(import_node_path2.default.join(projAbs, "public", "index.html")) ? `/hermes-apps/${encodeURIComponent(d.name)}/public/` : null;
    projects.push({
      slug: d.name,
      name: d.name.replace(/_/g, " "),
      fileCount,
      hasIndexHtml,
      previewUrl,
      updatedAt: stat.mtimeMs
    });
  }
  projects.sort((a, b) => b.updatedAt - a.updatedAt);
  return projects;
}
async function readWorkspaceFile(relPath) {
  await ensureWorkspaceRoot();
  const abs = resolveSafeWorkspacePath(relPath);
  const stat = await import_promises.default.stat(abs);
  if (!stat.isFile()) {
    throw new Error(`La ruta "${relPath}" no es un archivo.`);
  }
  const ext = import_node_path2.default.extname(abs).toLowerCase();
  const binaryExts = /* @__PURE__ */ new Set([".png", ".jpg", ".jpeg", ".webp", ".map", ".wav", ".mp3", ".webm", ".zip", ".fpg"]);
  const buf = await import_promises.default.readFile(abs);
  if (binaryExts.has(ext)) {
    return {
      path: toWorkspaceRelative(abs),
      isBinary: true,
      content: buf.toString("base64"),
      sizeBytes: buf.length
    };
  }
  return {
    path: toWorkspaceRelative(abs),
    isBinary: false,
    content: buf.toString("utf8"),
    sizeBytes: buf.length
  };
}
async function writeWorkspaceFile(relPath, content, encoding = "utf8") {
  await ensureWorkspaceRoot();
  const abs = resolveSafeWorkspacePath(relPath);
  await import_promises.default.mkdir(import_node_path2.default.dirname(abs), { recursive: true });
  const buf = encoding === "base64" ? Buffer.from(content, "base64") : Buffer.from(content ?? "", "utf8");
  await import_promises.default.writeFile(abs, buf);
  return {
    path: toWorkspaceRelative(abs),
    sizeBytes: buf.length
  };
}
async function editWorkspaceFile(relPath, findText, replaceText) {
  const existing = await readWorkspaceFile(relPath);
  if (existing.isBinary) {
    throw new Error(`No se puede editar como texto un archivo binario: ${relPath}`);
  }
  if (!findText || !existing.content.includes(findText)) {
    throw new Error(`No se encontr\xF3 el fragmento buscado en "${relPath}".`);
  }
  const nextContent = existing.content.split(findText).join(replaceText);
  const count = existing.content.split(findText).length - 1;
  const saved = await writeWorkspaceFile(relPath, nextContent, "utf8");
  return { ...saved, replacements: count };
}
async function deleteWorkspaceEntry(relPath) {
  await ensureWorkspaceRoot();
  const abs = resolveSafeWorkspacePath(relPath, false);
  if (abs === HERMES_WORKSPACE_ROOT) {
    throw new Error("No se puede eliminar la ra\xEDz del workspace.");
  }
  if (!import_node_fs2.default.existsSync(abs)) {
    throw new Error(`No existe "${relPath}".`);
  }
  await import_promises.default.rm(abs, { recursive: true, force: true });
  return { deleted: toWorkspaceRelative(abs) };
}
async function searchWorkspaceFiles(query, subDir = "") {
  const q = (query || "").trim().toLowerCase();
  if (!q) return [];
  const entries = await listWorkspaceTree(subDir);
  const matches = [];
  const textExts = /* @__PURE__ */ new Set([".html", ".htm", ".css", ".js", ".ts", ".tsx", ".jsx", ".json", ".md", ".txt", ".prg", ".div", ".py", ".yml", ".yaml", ".sql"]);
  for (const entry of entries) {
    if (matches.length >= 40) break;
    if (entry.type !== "file") continue;
    if (entry.name.toLowerCase().includes(q)) {
      matches.push({ path: entry.path, line: 0, preview: `Nombre de archivo: ${entry.name}` });
    }
    const ext = import_node_path2.default.extname(entry.name).toLowerCase();
    if (!textExts.has(ext) || entry.size > 25e4) continue;
    try {
      const file = await readWorkspaceFile(entry.path);
      const lines = file.content.split("\n");
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].toLowerCase().includes(q)) {
          matches.push({
            path: entry.path,
            line: i + 1,
            preview: lines[i].trim().slice(0, 140)
          });
          if (matches.length >= 40) break;
        }
      }
    } catch {
    }
  }
  return matches;
}
async function buildWorkspaceProjectZip(projectRelPath = "") {
  await ensureWorkspaceRoot();
  const targetAbs = projectRelPath ? resolveSafeWorkspacePath(projectRelPath, true) : HERMES_WORKSPACE_ROOT;
  if (!import_node_fs2.default.existsSync(targetAbs)) {
    throw new Error("Carpeta de proyecto no encontrada.");
  }
  const zip = new import_jszip3.default();
  const addDir = async (dirAbs, zipPrefix) => {
    const dirents = await import_promises.default.readdir(dirAbs, { withFileTypes: true });
    for (const d of dirents) {
      if (d.name.startsWith(".") || BLOCKED_SEGMENT_NAMES.has(d.name.toLowerCase())) continue;
      const full = import_node_path2.default.join(dirAbs, d.name);
      const entryZipPath = zipPrefix ? `${zipPrefix}/${d.name}` : d.name;
      if (d.isDirectory()) {
        await addDir(full, entryZipPath);
      } else if (d.isFile()) {
        const data = await import_promises.default.readFile(full);
        zip.file(entryZipPath, data);
      }
    }
  };
  await addDir(targetAbs, "");
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
async function appendProjectAssetManifest(projectSlug, entry) {
  const manifestRelPath = `${projectSlug}/assets/manifest.json`;
  let existing = {
    projectSlug,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    assets: []
  };
  try {
    const prev = await readWorkspaceFile(manifestRelPath);
    if (!prev.isBinary && prev.content.trim()) {
      const parsed = JSON.parse(prev.content);
      if (parsed && Array.isArray(parsed.assets)) {
        existing = {
          projectSlug,
          updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
          assets: parsed.assets
        };
      }
    }
  } catch {
  }
  const filtered = existing.assets.filter(
    (a) => !(a.slug === entry.slug && a.kind === entry.kind)
  );
  filtered.unshift(entry);
  existing.assets = filtered.slice(0, 200);
  existing.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  await writeWorkspaceFile(manifestRelPath, JSON.stringify(existing, null, 2), "utf8");
  return manifestRelPath;
}
var VALID_TEXTURE_MOTIFS = [
  "stone_brick",
  "cyber_circuit",
  "wood_plank",
  "crystal_ore",
  "organic_foliage",
  "plasma_nebula",
  "terrain_island",
  "retro_ship"
];
var VALID_MAP_STYLES = ["sprite", "tilemap", "heightmap", "backdrop"];
var VALID_SCENE_TYPES = [
  "space_warp",
  "cyber_grid",
  "retro_arcade",
  "island_flyover",
  "crypto_pulse",
  "aurora_waves"
];
function sanitizeMediaAiPlan(raw) {
  if (!raw || typeof raw !== "object") return void 0;
  const plan = {};
  if (Array.isArray(raw.palette)) {
    const cleanHex = raw.palette.map((c) => String(c || "").trim()).filter((c) => /^#[0-9a-fA-F]{6}$/.test(c)).slice(0, 6);
    if (cleanHex.length >= 2) plan.palette = cleanHex;
  }
  if (typeof raw.motif === "string" && VALID_TEXTURE_MOTIFS.includes(raw.motif)) {
    plan.motif = raw.motif;
  }
  if (typeof raw.style === "string" && VALID_MAP_STYLES.includes(raw.style)) {
    plan.style = raw.style;
  }
  if (typeof raw.genre === "string" && raw.genre.trim()) {
    plan.genre = raw.genre.trim().slice(0, 40);
  }
  if (typeof raw.scaleName === "string" && raw.scaleName.trim()) {
    plan.scaleName = raw.scaleName.trim().slice(0, 40);
  }
  if (typeof raw.bpm === "number" && Number.isFinite(raw.bpm)) {
    plan.bpm = Math.max(65, Math.min(185, Math.round(raw.bpm)));
  }
  if (raw.leadWave === "square" || raw.leadWave === "saw" || raw.leadWave === "triangle" || raw.leadWave === "sine") {
    plan.leadWave = raw.leadWave;
  }
  if (typeof raw.rootMidi === "number" && Number.isFinite(raw.rootMidi)) {
    plan.rootMidi = Math.max(36, Math.min(72, Math.round(raw.rootMidi)));
  }
  if (Array.isArray(raw.chordRoots)) {
    const roots = raw.chordRoots.map((n) => Number(n)).filter((n) => Number.isFinite(n)).map((n) => Math.max(32, Math.min(76, Math.round(n)))).slice(0, 8);
    if (roots.length >= 2) plan.chordRoots = roots;
  }
  if (Array.isArray(raw.melodyPattern)) {
    const pat = raw.melodyPattern.map((n) => Number(n)).filter((n) => Number.isFinite(n)).map((n) => Math.max(-1, Math.min(24, Math.round(n)))).slice(0, 16);
    if (pat.length >= 4) plan.melodyPattern = pat;
  }
  if (typeof raw.sceneType === "string" && VALID_SCENE_TYPES.includes(raw.sceneType)) {
    plan.sceneType = raw.sceneType;
  }
  if (typeof raw.title === "string" && raw.title.trim()) {
    plan.title = raw.title.trim().slice(0, 44);
  }
  if (typeof raw.subtitle === "string" && raw.subtitle.trim()) {
    plan.subtitle = raw.subtitle.trim().slice(0, 64);
  }
  return Object.keys(plan).length > 0 ? plan : void 0;
}
function extractFirstJsonObject(rawText) {
  const cleaned = rawText.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}
async function planMultimediaWithLlm(params) {
  const sanitizedClientPlan = sanitizeMediaAiPlan(params.clientAiPlan);
  const mode = params.engineMode || "auto";
  if (sanitizedClientPlan && (mode === "webllm" || mode === "auto")) {
    return {
      plan: sanitizedClientPlan,
      engineUsed: mode === "webllm" ? "WebLLM Local + S\xEDntesis Procedural" : "WebLLM + Hermes Synth"
    };
  }
  if (mode === "local_synth" || mode === "webllm") {
    return { plan: sanitizedClientPlan, engineUsed: "S\xEDntesis Algor\xEDtmica Local" };
  }
  const provider = params.provider || "local";
  const effectiveKey = params.apiKey && params.apiKey.trim() || (provider === "gemini" ? process.env.GEMINI_API_KEY || "" : "");
  const isLocalCustomEndpoint = provider === "custom" && Boolean(params.baseUrl && /localhost|127\.0\.0\.1|ollama/i.test(params.baseUrl));
  if (provider === "local" || !effectiveKey && !isLocalCustomEndpoint) {
    return { plan: sanitizedClientPlan, engineUsed: "S\xEDntesis Algor\xEDtmica Local" };
  }
  const schemaHint = params.kind === "map" ? `Devuelve SOLO JSON v\xE1lido con: {"palette":["#rrggbb","#rrggbb","#rrggbb","#rrggbb"],"motif":"stone_brick|cyber_circuit|wood_plank|crystal_ore|organic_foliage|plasma_nebula|terrain_island|retro_ship","style":"tilemap|sprite|heightmap|backdrop"}` : params.kind === "music" ? `Devuelve SOLO JSON v\xE1lido con: {"genre":"texto","scaleName":"texto","bpm":120,"leadWave":"square|saw|triangle|sine","rootMidi":48,"chordRoots":[48,44,46,43],"melodyPattern":[0,4,7,11,12,7,4,-1]}` : `Devuelve SOLO JSON v\xE1lido con: {"sceneType":"space_warp|cyber_grid|retro_arcade|island_flyover|crypto_pulse|aurora_waves","palette":["#rrggbb","#rrggbb","#rrggbb","#rrggbb"],"bpm":120,"title":"TITULO CORTO","subtitle":"Subtitulo breve"}`;
  const directorInstruction = `Eres un Director de Arte y Audio para videojuegos retro/3D. Analiza el prompt del usuario y responde \xFAnicamente con JSON estricto sin explicaciones ni markdown.
${schemaHint}
Prompt del usuario: ${params.prompt}`;
  try {
    if (provider === "gemini") {
      const requestedModel = (params.model || "").trim();
      const freeGeminiModel = requestedModel === "gemini-3.1-flash-lite" ? "gemini-3.1-flash-lite" : "gemini-4-hydrogen";
      const ai = new import_genai.GoogleGenAI({ apiKey: effectiveKey });
      const resp = await Promise.race([
        ai.models.generateContent({
          model: freeGeminiModel,
          contents: directorInstruction,
          config: { temperature: 0.35, maxOutputTokens: 320 }
        }),
        new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 7e3))
      ]);
      const parsed = extractFirstJsonObject(resp.text || "");
      const plan = sanitizeMediaAiPlan(parsed);
      if (plan) {
        return { plan, engineUsed: `Gemini (${freeGeminiModel}) + Hermes Synth` };
      }
    } else if (provider === "anthropic") {
      const model = (params.model || "claude-3-5-sonnet-20241022").trim();
      const upstream = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": effectiveKey,
          "anthropic-version": "2023-06-01"
        },
        body: JSON.stringify({
          model,
          max_tokens: 320,
          messages: [{ role: "user", content: directorInstruction }]
        }),
        signal: AbortSignal.timeout(7e3)
      });
      if (upstream.ok) {
        const data = await upstream.json();
        const text = Array.isArray(data?.content) ? data.content.map((b) => b?.text || "").join("\n") : "";
        const plan = sanitizeMediaAiPlan(extractFirstJsonObject(text));
        if (plan) return { plan, engineUsed: `Anthropic (${model}) + Hermes Synth` };
      }
    } else {
      const defaultUrls = {
        deepseek: "https://api.deepseek.com/v1/chat/completions",
        openai: "https://api.openai.com/v1/chat/completions",
        groq: "https://api.groq.com/openai/v1/chat/completions",
        openrouter: "https://openrouter.ai/api/v1/chat/completions",
        custom: params.baseUrl || "http://localhost:11434/v1/chat/completions"
      };
      const defaultModels = {
        deepseek: "deepseek-chat",
        openai: "gpt-4o-mini",
        groq: "llama-3.3-70b-versatile",
        openrouter: "deepseek/deepseek-chat",
        custom: "llama3.1"
      };
      let endpoint = (params.baseUrl || defaultUrls[provider] || defaultUrls.openai).trim();
      if (provider === "custom" && !endpoint.endsWith("/chat/completions")) {
        endpoint = `${endpoint.replace(/\/+$/, "")}/chat/completions`;
      }
      const model = (params.model || defaultModels[provider] || "gpt-4o-mini").trim();
      const headers = { "Content-Type": "application/json" };
      if (effectiveKey) headers.Authorization = `Bearer ${effectiveKey}`;
      const upstream = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model,
          temperature: 0.35,
          max_tokens: 320,
          messages: [{ role: "user", content: directorInstruction }]
        }),
        signal: AbortSignal.timeout(7e3)
      });
      if (upstream.ok) {
        const data = await upstream.json();
        const text = data?.choices?.[0]?.message?.content || "";
        const plan = sanitizeMediaAiPlan(extractFirstJsonObject(text));
        if (plan) {
          return {
            plan,
            engineUsed: `${isLocalCustomEndpoint ? "Ollama Local" : provider} (${model}) + Hermes Synth`
          };
        }
      }
    }
  } catch {
  }
  return { plan: sanitizedClientPlan, engineUsed: "S\xEDntesis Algor\xEDtmica Local" };
}
async function createMapAssetOnDisk(params) {
  const projSlug = slugifyProject(params.projectSlug || "proyecto_actual", "proyecto_actual");
  const synth = synthesizeDivMapFromPrompt({
    prompt: params.prompt,
    name: params.name,
    width: params.width,
    height: params.height,
    style: params.style,
    aiPlan: params.aiPlan
  });
  const folder = params.targetDir ? `${params.targetDir.replace(/\/+$/, "")}` : `${projSlug}/assets/textures`;
  const mapRelPath = `${folder}/${synth.slug}.map`;
  const pngRelPath = `${folder}/${synth.slug}.png`;
  await writeWorkspaceFile(mapRelPath, synth.mapBuffer.toString("base64"), "base64");
  await writeWorkspaceFile(pngRelPath, synth.pngBuffer.toString("base64"), "base64");
  const engineUsed = params.engineUsed || "S\xEDntesis Algor\xEDtmica Local";
  const manifestPath = await appendProjectAssetManifest(projSlug, {
    id: `map_${synth.slug}`,
    kind: "texture_map",
    name: synth.name,
    slug: synth.slug,
    prompt: params.prompt,
    primaryPath: pngRelPath,
    secondaryPath: mapRelPath,
    engineUsed,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    metadata: { width: synth.width, height: synth.height, style: synth.style }
  });
  return {
    id: `map_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    kind: "map",
    name: synth.name,
    slug: synth.slug,
    summary: synth.summary,
    diskPath: mapRelPath,
    pngDiskPath: pngRelPath,
    projectSlug: projSlug,
    manifestPath,
    engineUsed,
    previewDataUrl: `data:image/png;base64,${synth.pngBuffer.toString("base64")}`,
    mapDataBase64: synth.mapBuffer.toString("base64"),
    width: synth.width,
    height: synth.height,
    style: synth.style
  };
}
async function createMusicAssetOnDisk(params) {
  const projSlug = slugifyProject(params.projectSlug || "proyecto_actual", "proyecto_actual");
  const synth = synthesizeMusicWavFromPrompt({
    prompt: params.prompt,
    name: params.name,
    durationSec: params.durationSec,
    bpm: params.bpm,
    aiPlan: params.aiPlan
  });
  const folder = params.targetDir ? `${params.targetDir.replace(/\/+$/, "")}` : `${projSlug}/assets/audio`;
  const wavRelPath = `${folder}/${synth.slug}.wav`;
  await writeWorkspaceFile(wavRelPath, synth.wavBuffer.toString("base64"), "base64");
  const engineUsed = params.engineUsed || "S\xEDntesis Algor\xEDtmica Local";
  const manifestPath = await appendProjectAssetManifest(projSlug, {
    id: `music_${synth.slug}`,
    kind: "music_wav",
    name: synth.name,
    slug: synth.slug,
    prompt: params.prompt,
    primaryPath: wavRelPath,
    engineUsed,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    metadata: {
      durationSec: synth.durationSec,
      bpm: synth.bpm,
      genre: synth.genre,
      scaleName: synth.scaleName
    }
  });
  return {
    id: `music_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    kind: "music",
    name: synth.name,
    slug: synth.slug,
    summary: synth.summary,
    diskPath: wavRelPath,
    projectSlug: projSlug,
    manifestPath,
    engineUsed,
    audioDataUrl: `data:audio/wav;base64,${synth.wavBuffer.toString("base64")}`,
    durationSec: synth.durationSec,
    bpm: synth.bpm,
    genre: synth.genre,
    scaleName: synth.scaleName
  };
}
async function createVideoSpecOnDisk(params) {
  const projSlug = slugifyProject(params.projectSlug || "proyecto_actual", "proyecto_actual");
  const spec = synthesizeVideoSpecFromPrompt({
    prompt: params.prompt,
    name: params.name,
    durationSec: params.durationSec,
    width: params.width,
    height: params.height,
    aiPlan: params.aiPlan
  });
  const folder = params.targetDir ? `${params.targetDir.replace(/\/+$/, "")}` : `${projSlug}/assets/videos`;
  const posterRelPath = `${folder}/${spec.slug}_poster.png`;
  const specRelPath = `${folder}/${spec.slug}.video.json`;
  const webmRelPath = `${folder}/${spec.slug}.webm`;
  const posterDataUrl = `data:image/png;base64,${spec.posterPngBuffer.toString("base64")}`;
  await writeWorkspaceFile(posterRelPath, spec.posterPngBuffer.toString("base64"), "base64");
  const engineUsed = params.engineUsed || "S\xEDntesis Algor\xEDtmica Local";
  const jsonSpec = {
    name: spec.name,
    slug: spec.slug,
    prompt: spec.prompt,
    sceneType: spec.sceneType,
    title: spec.title,
    subtitle: spec.subtitle,
    durationSec: spec.durationSec,
    fps: spec.fps,
    width: spec.width,
    height: spec.height,
    palette: spec.palette,
    bpm: spec.bpm,
    posterPath: posterRelPath,
    videoPath: webmRelPath,
    engineUsed
  };
  await writeWorkspaceFile(specRelPath, JSON.stringify(jsonSpec, null, 2), "utf8");
  const manifestPath = await appendProjectAssetManifest(projSlug, {
    id: `video_${spec.slug}`,
    kind: "video_clip",
    name: spec.name,
    slug: spec.slug,
    prompt: params.prompt,
    primaryPath: webmRelPath,
    secondaryPath: specRelPath,
    posterPath: posterRelPath,
    engineUsed,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    metadata: {
      sceneType: spec.sceneType,
      durationSec: spec.durationSec,
      width: spec.width,
      height: spec.height,
      bpm: spec.bpm
    }
  });
  return {
    id: `video_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    kind: "video",
    name: spec.name,
    slug: spec.slug,
    summary: spec.summary,
    diskPath: webmRelPath,
    pngDiskPath: posterRelPath,
    projectSlug: projSlug,
    manifestPath,
    engineUsed,
    previewDataUrl: posterDataUrl,
    durationSec: spec.durationSec,
    width: spec.width,
    height: spec.height,
    bpm: spec.bpm,
    videoSpec: {
      name: spec.name,
      slug: spec.slug,
      prompt: spec.prompt,
      sceneType: spec.sceneType,
      title: spec.title,
      subtitle: spec.subtitle,
      durationSec: spec.durationSec,
      fps: spec.fps,
      width: spec.width,
      height: spec.height,
      palette: spec.palette,
      bpm: spec.bpm,
      posterDataUrl
    }
  };
}
async function saveVideoWebmIntoProject(params) {
  const projSlug = slugifyProject(params.projectSlug || "proyecto_actual", "proyecto_actual");
  const safeSlug = slugifyProject(params.slug || "video_clip", "video_clip");
  const webmRelPath = `${projSlug}/assets/videos/${safeSlug}.webm`;
  const posterRelPath = `${projSlug}/assets/videos/${safeSlug}_poster.png`;
  const specRelPath = `${projSlug}/assets/videos/${safeSlug}.video.json`;
  const written = await writeWorkspaceFile(webmRelPath, params.base64, "base64");
  const manifestPath = await appendProjectAssetManifest(projSlug, {
    id: `video_${safeSlug}`,
    kind: "video_clip",
    name: params.name || safeSlug,
    slug: safeSlug,
    prompt: params.prompt || "",
    primaryPath: webmRelPath,
    secondaryPath: specRelPath,
    posterPath: posterRelPath,
    engineUsed: params.engineUsed || "S\xEDntesis Algor\xEDtmica Local",
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    metadata: {
      durationSec: params.durationSec,
      width: params.width,
      height: params.height,
      bpm: params.bpm,
      sizeBytes: written.sizeBytes
    }
  });
  return {
    diskPath: written.path,
    manifestPath,
    sizeBytes: written.sizeBytes,
    projectSlug: projSlug
  };
}
var AGENT_SYSTEM_PROMPT = `Eres Hermes Agente Aut\xF3nomo (estilo DeepSeek / Claude Code) integrado en WXDIV 3.0.
Tienes herramientas reales para leer, buscar, crear y editar archivos en el disco dentro de \`hermes-workspace/\`, adem\xE1s de algoritmos dedicados para sintetizar im\xE1genes \`.MAP\` de DIV Games Studio, m\xFAsica \`.WAV\` est\xE9reo y videos procedurales \`.WEBM\` a partir de prompts.

REGLAS DE EJECUCI\xD3N:
1. Puedes crear CUALQUIER tipo de aplicaci\xF3n o sistema solicitado:
   - Aplicaciones Web completas (HTML5/CSS/JS moderno, dashboards, e-commerce, SaaS, juegos canvas) dentro de \`hermes-workspace/<nombre_proyecto>/index.html\` (se previsualiza en vivo en \`/hermes-apps/<nombre_proyecto>/\`).
   - Sistemas backend / APIs REST en Node.js / Express / TypeScript / Python (\`server.ts\`, \`package.json\`, \`main.py\`, \`README.md\`, pruebas).
   - Programas en DIV Games Studio (\`main.prg\`) y sus assets gr\xE1ficos/sonoros (\`.map\`, \`.wav\`).
2. Cuando el usuario pida crear un proyecto o app, usa \`write_file\` para escribir TODOS los archivos necesarios completos (sin placeholders ni "TODO"), creando una carpeta limpia \`<nombre_proyecto>/...\`.
3. Cuando el usuario pida im\xE1genes \`.map\`, sprites, tiles, texturas, m\xFAsica o videos, usa \`generate_map_asset\`, \`generate_music_asset\` o \`generate_video_asset\` y guarda tambi\xE9n referencias \xFAtiles si construyes un proyecto.
4. Siempre responde en espa\xF1ol claro al final resumiendo qu\xE9 archivos escribiste en disco, qu\xE9 algoritmos multimedia ejecutaste y c\xF3mo probar o previsualizar el resultado.`;
var GEMINI_TOOL_DECLARATIONS = [
  {
    name: "list_files",
    description: "Lista archivos y carpetas existentes en hermes-workspace o en una subcarpeta.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        sub_dir: { type: import_genai.Type.STRING, description: "Subcarpeta relativa opcional (vac\xEDo = ra\xEDz)." }
      }
    }
  },
  {
    name: "read_file",
    description: "Lee el contenido de texto de un archivo en hermes-workspace.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        path: { type: import_genai.Type.STRING, description: "Ruta relativa dentro de hermes-workspace." }
      },
      required: ["path"]
    }
  },
  {
    name: "write_file",
    description: "Crea o sobrescribe un archivo completo en hermes-workspace.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        path: { type: import_genai.Type.STRING, description: "Ruta relativa (ej: mi_app/index.html)." },
        content: { type: import_genai.Type.STRING, description: "Contenido completo del archivo." }
      },
      required: ["path", "content"]
    }
  },
  {
    name: "edit_file",
    description: "Reemplaza un bloque de texto exacto dentro de un archivo existente.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        path: { type: import_genai.Type.STRING, description: "Ruta relativa del archivo." },
        find: { type: import_genai.Type.STRING, description: "Texto exacto a reemplazar." },
        replace: { type: import_genai.Type.STRING, description: "Nuevo texto." }
      },
      required: ["path", "find", "replace"]
    }
  },
  {
    name: "delete_file",
    description: "Elimina un archivo o carpeta dentro de hermes-workspace.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        path: { type: import_genai.Type.STRING, description: "Ruta relativa a eliminar." }
      },
      required: ["path"]
    }
  },
  {
    name: "search_files",
    description: "Busca archivos o l\xEDneas de c\xF3digo por texto dentro de hermes-workspace.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        query: { type: import_genai.Type.STRING, description: "Texto a buscar." },
        sub_dir: { type: import_genai.Type.STRING, description: "Subcarpeta opcional." }
      },
      required: ["query"]
    }
  },
  {
    name: "generate_map_asset",
    description: "Genera una imagen binaria DIV (.MAP) y vista previa (.PNG) desde un prompt usando s\xEDntesis procedural FBM/SDF + Floyd-Steinberg 256 colores.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        prompt: { type: import_genai.Type.STRING, description: "Descripci\xF3n visual del sprite, mapa, tile o terreno." },
        name: { type: import_genai.Type.STRING, description: "Nombre corto sin extensi\xF3n." },
        width: { type: import_genai.Type.NUMBER, description: "Ancho en p\xEDxeles (32-512)." },
        height: { type: import_genai.Type.NUMBER, description: "Alto en p\xEDxeles (32-512)." },
        style: { type: import_genai.Type.STRING, description: "sprite | tilemap | heightmap | backdrop" },
        target_dir: { type: import_genai.Type.STRING, description: "Carpeta destino opcional (por defecto assets/maps)." }
      },
      required: ["prompt"]
    }
  },
  {
    name: "generate_music_asset",
    description: "Sintetiza una pista musical est\xE9reo .WAV desde un prompt usando secuenciador polif\xF3nico y reverb.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        prompt: { type: import_genai.Type.STRING, description: "Descripci\xF3n de estilo, ambiente o ritmo musical." },
        name: { type: import_genai.Type.STRING, description: "Nombre corto de pista." },
        duration_sec: { type: import_genai.Type.NUMBER, description: "Duraci\xF3n en segundos (4-24)." },
        bpm: { type: import_genai.Type.NUMBER, description: "Tempo BPM (70-180)." },
        target_dir: { type: import_genai.Type.STRING, description: "Carpeta destino opcional." }
      },
      required: ["prompt"]
    }
  },
  {
    name: "generate_video_asset",
    description: "Genera un video procedural (especificaci\xF3n animada 24fps para WebM + p\xF3ster PNG) desde un prompt.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        prompt: { type: import_genai.Type.STRING, description: "Descripci\xF3n visual de la escena de video." },
        name: { type: import_genai.Type.STRING, description: "Nombre corto del video." },
        duration_sec: { type: import_genai.Type.NUMBER, description: "Duraci\xF3n en segundos (4-12)." },
        target_dir: { type: import_genai.Type.STRING, description: "Carpeta destino opcional." }
      },
      required: ["prompt"]
    }
  }
];
var OPENAI_TOOL_DEFINITIONS = GEMINI_TOOL_DECLARATIONS.map((decl) => ({
  type: "function",
  function: {
    name: decl.name,
    description: decl.description,
    parameters: {
      type: "object",
      properties: Object.fromEntries(
        Object.entries(decl.parameters?.properties || {}).map(([k, v]) => [
          k,
          {
            type: v.type === import_genai.Type.NUMBER ? "number" : "string",
            description: v.description
          }
        ])
      ),
      required: decl.parameters?.required || []
    }
  }
}));
var ANTHROPIC_TOOL_DEFINITIONS = OPENAI_TOOL_DEFINITIONS.map((t) => ({
  name: t.function.name,
  description: t.function.description,
  input_schema: t.function.parameters
}));
async function executeAgentTool(toolName, args, ctx) {
  const actionId = `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const targetPath = typeof args?.path === "string" ? args.path : typeof args?.target_dir === "string" ? args.target_dir : void 0;
  const runningRecord = {
    id: actionId,
    tool: toolName,
    status: "running",
    path: targetPath,
    summary: `Ejecutando ${toolName}...`
  };
  ctx.callbacks?.onToolStart?.(runningRecord);
  try {
    let resultPayload = {};
    let summary = "";
    let finalPath = targetPath;
    let bytes;
    if (toolName === "list_files") {
      const entries = await listWorkspaceTree(String(args?.sub_dir || ""));
      summary = `${entries.length} elementos listados`;
      resultPayload = { entries: entries.slice(0, 120), total: entries.length };
    } else if (toolName === "read_file") {
      const file = await readWorkspaceFile(String(args?.path || ""));
      finalPath = file.path;
      bytes = file.sizeBytes;
      summary = `Le\xEDdo ${file.path} (${file.sizeBytes} B)`;
      resultPayload = {
        path: file.path,
        isBinary: file.isBinary,
        content: file.isBinary ? `[archivo binario ${file.sizeBytes} bytes]` : file.content.slice(0, 16e3)
      };
    } else if (toolName === "write_file") {
      const res = await writeWorkspaceFile(String(args?.path || ""), String(args?.content ?? ""), "utf8");
      finalPath = res.path;
      bytes = res.sizeBytes;
      if (!ctx.writtenFiles.includes(res.path)) ctx.writtenFiles.push(res.path);
      summary = `Escrito ${res.path} (${res.sizeBytes} B)`;
      resultPayload = { ok: true, path: res.path, sizeBytes: res.sizeBytes };
    } else if (toolName === "edit_file") {
      const res = await editWorkspaceFile(
        String(args?.path || ""),
        String(args?.find || ""),
        String(args?.replace ?? "")
      );
      finalPath = res.path;
      bytes = res.sizeBytes;
      if (!ctx.writtenFiles.includes(res.path)) ctx.writtenFiles.push(res.path);
      summary = `Editado ${res.path} (${res.replacements} cambio(s))`;
      resultPayload = { ok: true, ...res };
    } else if (toolName === "delete_file") {
      const res = await deleteWorkspaceEntry(String(args?.path || ""));
      finalPath = res.deleted;
      summary = `Eliminado ${res.deleted}`;
      resultPayload = { ok: true, deleted: res.deleted };
    } else if (toolName === "search_files") {
      const matches = await searchWorkspaceFiles(String(args?.query || ""), String(args?.sub_dir || ""));
      summary = `${matches.length} coincidencia(s) encontradas`;
      resultPayload = { matches };
    } else if (toolName === "generate_map_asset") {
      const styleRaw = String(args?.style || "").toLowerCase();
      const style = styleRaw === "sprite" || styleRaw === "tilemap" || styleRaw === "heightmap" || styleRaw === "backdrop" ? styleRaw : void 0;
      const asset = await createMapAssetOnDisk({
        prompt: String(args?.prompt || "textura retro"),
        name: args?.name ? String(args.name) : void 0,
        width: typeof args?.width === "number" ? args.width : void 0,
        height: typeof args?.height === "number" ? args.height : void 0,
        style,
        targetDir: args?.target_dir ? String(args.target_dir) : void 0,
        projectSlug: ctx.projectSlug
      });
      finalPath = asset.diskPath;
      if (!ctx.writtenFiles.includes(asset.diskPath)) ctx.writtenFiles.push(asset.diskPath);
      ctx.generatedMedia.push(asset);
      ctx.callbacks?.onMediaAsset?.(asset);
      summary = `.MAP + .PNG creados: ${asset.diskPath} (${asset.width}x${asset.height})`;
      resultPayload = {
        ok: true,
        diskPath: asset.diskPath,
        pngDiskPath: asset.pngDiskPath,
        width: asset.width,
        height: asset.height,
        style: asset.style,
        summary: asset.summary
      };
    } else if (toolName === "generate_music_asset") {
      const asset = await createMusicAssetOnDisk({
        prompt: String(args?.prompt || "musica arcade"),
        name: args?.name ? String(args.name) : void 0,
        durationSec: typeof args?.duration_sec === "number" ? args.duration_sec : void 0,
        bpm: typeof args?.bpm === "number" ? args.bpm : void 0,
        targetDir: args?.target_dir ? String(args.target_dir) : void 0,
        projectSlug: ctx.projectSlug
      });
      finalPath = asset.diskPath;
      if (!ctx.writtenFiles.includes(asset.diskPath)) ctx.writtenFiles.push(asset.diskPath);
      ctx.generatedMedia.push(asset);
      ctx.callbacks?.onMediaAsset?.(asset);
      summary = `M\xFAsica .WAV creada: ${asset.diskPath} (${asset.bpm} BPM, ${asset.durationSec}s)`;
      resultPayload = {
        ok: true,
        diskPath: asset.diskPath,
        bpm: asset.bpm,
        durationSec: asset.durationSec,
        genre: asset.genre,
        scaleName: asset.scaleName
      };
    } else if (toolName === "generate_video_asset") {
      const asset = await createVideoSpecOnDisk({
        prompt: String(args?.prompt || "intro retro espacial"),
        name: args?.name ? String(args.name) : void 0,
        durationSec: typeof args?.duration_sec === "number" ? args.duration_sec : void 0,
        targetDir: args?.target_dir ? String(args.target_dir) : void 0,
        projectSlug: ctx.projectSlug
      });
      finalPath = asset.diskPath;
      if (!ctx.writtenFiles.includes(asset.diskPath)) ctx.writtenFiles.push(asset.diskPath);
      ctx.generatedMedia.push(asset);
      ctx.callbacks?.onMediaAsset?.(asset);
      summary = `Video procedural generado: ${asset.diskPath} (${asset.durationSec}s)`;
      resultPayload = {
        ok: true,
        diskPath: asset.diskPath,
        durationSec: asset.durationSec,
        sceneType: asset.videoSpec?.sceneType
      };
    } else {
      throw new Error(`Herramienta desconocida: ${toolName}`);
    }
    const doneRecord = {
      id: actionId,
      tool: toolName,
      status: "done",
      path: finalPath,
      summary,
      bytes
    };
    ctx.toolActions.push(doneRecord);
    ctx.callbacks?.onToolResult?.(doneRecord);
    return resultPayload;
  } catch (err) {
    const errMsg = err?.message || "Error ejecutando herramienta";
    const errRecord = {
      id: actionId,
      tool: toolName,
      status: "error",
      path: targetPath,
      summary: errMsg
    };
    ctx.toolActions.push(errRecord);
    ctx.callbacks?.onToolResult?.(errRecord);
    return { error: errMsg };
  }
}
function deriveProjectRefFromWrittenFiles(writtenFiles) {
  if (writtenFiles.length === 0) return void 0;
  const counts = /* @__PURE__ */ new Map();
  for (const rel of writtenFiles) {
    const seg = rel.split("/")[0];
    if (!seg || seg === "assets") continue;
    counts.set(seg, (counts.get(seg) || 0) + 1);
  }
  const topSlug = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!topSlug) return void 0;
  const projAbs = import_node_path2.default.join(HERMES_WORKSPACE_ROOT, topSlug);
  let previewUrl = null;
  if (import_node_fs2.default.existsSync(import_node_path2.default.join(projAbs, "index.html"))) {
    previewUrl = `/hermes-apps/${encodeURIComponent(topSlug)}/`;
  } else if (import_node_fs2.default.existsSync(import_node_path2.default.join(projAbs, "public", "index.html"))) {
    previewUrl = `/hermes-apps/${encodeURIComponent(topSlug)}/public/`;
  }
  return {
    slug: topSlug,
    files: writtenFiles.filter((f) => f.startsWith(`${topSlug}/`)),
    previewUrl
  };
}
async function runDeterministicOfflineAgent(options, ctx) {
  const prompt = options.prompt.trim();
  const p = prompt.toLowerCase();
  const wantsMap = /\b(\.map|imagen\s+map|mapa\s+div|sprite|textura|heightmap|terreno|tileset|icono)\b/i.test(p);
  const wantsMusic = /\b(m[uú]sica|cancion|canci[oó]n|pista|banda\s+sonora|audio|\.wav|melodia|beat|soundtrack)\b/i.test(p);
  const wantsVideo = /\b(video|animacion|animaci[oó]n|clip|intro\s+video|\.webm|trailer)\b/i.test(p);
  const wantsOnlyMedia = (wantsMap || wantsMusic || wantsVideo) && !/\b(app|aplicaci[oó]n|sistema|api|servidor|dashboard|crm|tienda|web|landing|juego|bot|python|express|node)\b/i.test(p);
  const summaryParts = [];
  if (wantsMap) {
    const res = await executeAgentTool(
      "generate_map_asset",
      { prompt, width: 128, height: 128 },
      ctx
    );
    if (res.ok) {
      summaryParts.push(`\u2022 Imagen DIV \`.MAP\` (\`${res.diskPath}\`, ${res.width}x${res.height}, estilo \`${res.style}\`)`);
    }
  }
  if (wantsMusic) {
    const res = await executeAgentTool(
      "generate_music_asset",
      { prompt, duration_sec: 10 },
      ctx
    );
    if (res.ok) {
      summaryParts.push(`\u2022 Pista musical \`.WAV\` (\`${res.diskPath}\`, ${res.bpm} BPM, ${res.genre})`);
    }
  }
  if (wantsVideo) {
    const res = await executeAgentTool(
      "generate_video_asset",
      { prompt, duration_sec: 6 },
      ctx
    );
    if (res.ok) {
      summaryParts.push(`\u2022 Video procedural \`.WEBM\` (\`${res.diskPath}\`, escena \`${res.sceneType}\`, ${res.durationSec}s)`);
    }
  }
  if (wantsOnlyMedia && summaryParts.length > 0) {
    const text2 = `He ejecutado los algoritmos de s\xEDntesis y guardado los archivos en disco:

${summaryParts.join("\n")}

Puedes reproducir, previsualizar o descargar cada recurso directamente desde las tarjetas de abajo.`;
    ctx.callbacks?.onChunk?.(text2);
    return { text: text2, modelUsed: "hermes-media-synth-v1" };
  }
  const slug = slugifyProject(
    options.projectHint || prompt.split(/\s+/).slice(0, 4).join("_"),
    "sistema_hermes"
  );
  const isBackendNode = /\b(api|rest|express|backend|servidor|node|microservicio|crud\s+server)\b/i.test(p);
  const isPythonSystem = /\b(python|\.py|script\s+python|scraper|automatizaci[oó]n\s+python)\b/i.test(p);
  const isDivProject = /\b(div|prg|wxdiv|proceso\s+div)\b/i.test(p) && !/\b(html|react|web|dashboard|api|python)\b/i.test(p);
  if (isDivProject) {
    const mapAsset = await executeAgentTool(
      "generate_map_asset",
      { prompt: `${prompt} sprite principal`, name: `${slug}_hero`, width: 64, height: 64, style: "sprite", target_dir: `${slug}/assets` },
      ctx
    );
    const wavAsset = await executeAgentTool(
      "generate_music_asset",
      { prompt: `${prompt} soundtrack`, name: `${slug}_bgm`, duration_sec: 8, target_dir: `${slug}/assets` },
      ctx
    );
    const divPrg = `PROGRAM ${slug};
GLOBAL
  puntos = 0;
  snd_bgm = 0;
BEGIN
  set_mode(m640x480);
  set_fps(60);
  screen_color(rgb(12, 18, 34));
  // Carga de recursos generados en disco:
  // load_map("${mapAsset.diskPath || "assets/hero.map"}");
  // snd_bgm = load_wav("${wavAsset.diskPath || "assets/bgm.wav"}", 1);
  jugador_hermes(320, 380);
  LOOP
    write(0, 16, 16, 0, "PROYECTO: ${slug.toUpperCase()}");
    write_int(0, 16, 36, 0, &puntos);
    FRAME;
  END
END

PROCESS jugador_hermes(x, y)
PRIVATE
  vel = 5;
BEGIN
  graph = 1;
  size = 100;
  LOOP
    IF (key(_left) OR key(_a)) x -= vel; END
    IF (key(_right) OR key(_d)) x += vel; END
    IF (key(_up) OR key(_w)) y -= vel; END
    IF (key(_down) OR key(_s)) y += vel; END
    IF (x < 24) x = 24; END
    IF (x > 616) x = 616; END
    FRAME;
  END
END
`;
    await executeAgentTool("write_file", { path: `${slug}/main.prg`, content: divPrg }, ctx);
    await executeAgentTool(
      "write_file",
      {
        path: `${slug}/README.md`,
        content: `# ${slug}

Proyecto DIV Games Studio generado en disco por Hermes.

- C\xF3digo fuente: \`main.prg\`
- Assets generados: \`${slug}/assets/\`
`
      },
      ctx
    );
  } else if (isPythonSystem) {
    const pyMain = `"""Sistema generado en disco por Hermes Agente: ${prompt.replace(/"/g, "'")}"""
from dataclasses import dataclass, field
from datetime import datetime
import json
from pathlib import Path
from typing import List, Dict

DATA_FILE = Path(__file__).parent / "data_store.json"

@dataclass
class SystemRecord:
    id: str
    title: str
    status: str = "activo"
    created_at: str = field(default_factory=lambda: datetime.utcnow().isoformat())

class HermesSystemEngine:
    def __init__(self, storage_path: Path = DATA_FILE):
        self.storage_path = storage_path
        self.records: List[Dict] = []
        self.load()

    def load(self) -> None:
        if self.storage_path.exists():
            self.records = json.loads(self.storage_path.read_text(encoding="utf-8"))

    def save(self) -> None:
        self.storage_path.write_text(json.dumps(self.records, indent=2, ensure_ascii=False), encoding="utf-8")

    def add_record(self, title: str) -> Dict:
        rec = SystemRecord(id=f"rec_{len(self.records) + 1}", title=title).__dict__
        self.records.append(rec)
        self.save()
        return rec

if __name__ == "__main__":
    engine = HermesSystemEngine()
    created = engine.add_record("Operaci\xF3n inicial - ${slug}")
    print("Sistema ${slug} operativo:", json.dumps(created, ensure_ascii=False))
`;
    await executeAgentTool("write_file", { path: `${slug}/main.py`, content: pyMain }, ctx);
    await executeAgentTool(
      "write_file",
      {
        path: `${slug}/requirements.txt`,
        content: "# Dependencias est\xE1ndar Python 3.10+ (sin librer\xEDas externas obligatorias)\n"
      },
      ctx
    );
    await executeAgentTool(
      "write_file",
      {
        path: `${slug}/README.md`,
        content: `# ${slug} (Python System)

Prompt original: ${prompt}

## Ejecuci\xF3n
\`\`\`bash
python3 main.py
\`\`\`
`
      },
      ctx
    );
  } else if (isBackendNode) {
    const serverTs = `import express from "express";

const app = express();
const PORT = Number(process.env.PORT || 4000);
app.use(express.json());

interface ItemRecord {
  id: string;
  title: string;
  status: "activo" | "en_progreso" | "completado";
  updatedAt: string;
}

const store: ItemRecord[] = [
  {
    id: "item-1",
    title: "Registro inicial de ${slug}",
    status: "activo",
    updatedAt: new Date().toISOString(),
  },
];

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "${slug}", timestamp: new Date().toISOString() });
});

app.get("/api/items", (_req, res) => {
  res.json({ total: store.length, items: store });
});

app.post("/api/items", (req, res) => {
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  if (!title) return res.status(400).json({ error: "El campo title es obligatorio." });
  const created: ItemRecord = {
    id: \`item-\${Date.now().toString(36)}\`,
    title,
    status: "activo",
    updatedAt: new Date().toISOString(),
  };
  store.unshift(created);
  res.status(201).json(created);
});

app.listen(PORT, () => {
  console.log(\`Servicio ${slug} escuchando en http://localhost:\${PORT}\`);
});
`;
    const pkgJson = JSON.stringify(
      {
        name: slug,
        version: "1.0.0",
        type: "module",
        scripts: { start: "npx tsx server.ts" },
        dependencies: { express: "^4.21.0" },
        devDependencies: { tsx: "^4.19.0", typescript: "^5.6.0" }
      },
      null,
      2
    );
    await executeAgentTool("write_file", { path: `${slug}/package.json`, content: pkgJson }, ctx);
    await executeAgentTool("write_file", { path: `${slug}/server.ts`, content: serverTs }, ctx);
    await executeAgentTool(
      "write_file",
      {
        path: `${slug}/README.md`,
        content: `# ${slug} (API / Backend Express)

Generado en disco por Hermes.

## Endpoints
- \`GET /health\`
- \`GET /api/items\`
- \`POST /api/items\`
`
      },
      ctx
    );
  } else {
    const safeTitle = prompt.slice(0, 64).replace(/[<>]/g, "");
    const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle || slug}</title>
    <link rel="stylesheet" href="./styles.css" />
  </head>
  <body>
    <div class="app-shell">
      <header class="topbar">
        <div class="brand">
          <span class="brand-dot"></span>
          <div>
            <h1>${safeTitle || slug}</h1>
            <p class="subtitle">Sistema generado en disco por Hermes \xB7 Almacenamiento local activo</p>
          </div>
        </div>
        <div class="topbar-actions">
          <input id="searchInput" type="search" placeholder="Filtrar registros..." />
          <button id="exportBtn" class="btn-secondary" type="button">Exportar JSON</button>
        </div>
      </header>

      <section class="metrics-grid">
        <article class="metric-card">
          <span class="metric-label">Total Registros</span>
          <strong id="metricTotal" class="metric-value">0</strong>
        </article>
        <article class="metric-card">
          <span class="metric-label">Activos</span>
          <strong id="metricActive" class="metric-value">0</strong>
        </article>
        <article class="metric-card">
          <span class="metric-label">Completados</span>
          <strong id="metricDone" class="metric-value">0</strong>
        </article>
      </section>

      <main class="workspace-grid">
        <section class="panel">
          <h2>Nuevo Elemento</h2>
          <form id="createForm" class="create-form">
            <label>
              <span>T\xEDtulo / Operaci\xF3n</span>
              <input id="titleInput" type="text" required placeholder="Ej. M\xF3dulo principal, orden o tarea..." />
            </label>
            <label>
              <span>Categor\xEDa</span>
              <select id="categoryInput">
                <option value="Operaci\xF3n">Operaci\xF3n</option>
                <option value="Sistema">Sistema</option>
                <option value="Producto">Producto</option>
                <option value="Automatizaci\xF3n">Automatizaci\xF3n</option>
              </select>
            </label>
            <label>
              <span>Prioridad / Valor</span>
              <input id="valueInput" type="number" min="0" step="1" value="100" />
            </label>
            <button type="submit" class="btn-primary">Agregar al Sistema</button>
          </form>
        </section>

        <section class="panel panel-wide">
          <div class="panel-head">
            <h2>Registros del Sistema</h2>
            <span id="statusCounter" class="counter-label">0 elementos</span>
          </div>
          <div id="recordsList" class="records-list"></div>
        </section>
      </main>
    </div>
    <script src="./app.js"></script>
  </body>
</html>
`;
    const css = `:root {
  --bg: #f8fafc;
  --surface: #ffffff;
  --border: #e2e8f0;
  --text: #0f172a;
  --muted: #64748b;
  --accent: #7c2d48;
  --accent-hover: #642239;
  --ok: #2f6f4e;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  background: var(--bg);
  color: var(--text);
}
.app-shell {
  max-width: 1120px;
  margin: 0 auto;
  padding: 24px 16px 40px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.topbar {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 16px 20px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.brand { display: flex; align-items: center; gap: 12px; }
.brand-dot {
  width: 12px; height: 12px; border-radius: 999px; background: var(--accent);
}
.brand h1 { margin: 0; font-size: 18px; }
.subtitle { margin: 2px 0 0; font-size: 12px; color: var(--muted); }
.topbar-actions { display: flex; gap: 8px; flex-wrap: wrap; }
input, select {
  padding: 9px 12px;
  border-radius: 9px;
  border: 1px solid var(--border);
  font-size: 13px;
  background: #fff;
  color: var(--text);
}
.btn-primary {
  padding: 10px 16px; border: 0; border-radius: 9px;
  background: var(--accent); color: #fff; font-weight: 600; cursor: pointer;
}
.btn-primary:hover { background: var(--accent-hover); }
.btn-secondary {
  padding: 9px 14px; border: 1px solid var(--border); border-radius: 9px;
  background: #fff; color: var(--text); font-weight: 600; cursor: pointer;
}
.metrics-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px;
}
.metric-card {
  background: var(--surface); border: 1px solid var(--border); border-radius: 12px;
  padding: 14px 18px; display: flex; flex-direction: column; gap: 6px;
}
.metric-label { font-size: 12px; color: var(--muted); font-weight: 600; }
.metric-value { font-size: 26px; font-variant-numeric: tabular-nums; }
.workspace-grid {
  display: grid; grid-template-columns: 320px 1fr; gap: 16px;
}
@media (max-width: 820px) {
  .workspace-grid { grid-template-columns: 1fr; }
}
.panel {
  background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 18px;
}
.panel h2 { margin: 0 0 14px; font-size: 15px; }
.panel-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.panel-head h2 { margin: 0; }
.counter-label { font-size: 12px; color: var(--muted); }
.create-form { display: flex; flex-direction: column; gap: 12px; }
.create-form label { display: flex; flex-direction: column; gap: 5px; font-size: 12px; font-weight: 600; color: #334155; }
.records-list { display: flex; flex-direction: column; gap: 10px; }
.record-row {
  border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px;
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
}
.record-title { font-weight: 600; font-size: 14px; }
.record-meta { font-size: 12px; color: var(--muted); margin-top: 2px; font-variant-numeric: tabular-nums; }
.record-actions { display: flex; gap: 6px; }
.chip-btn {
  padding: 6px 10px; border-radius: 7px; border: 1px solid var(--border);
  background: #f8fafc; font-size: 12px; font-weight: 600; cursor: pointer;
}
.chip-btn.ok { background: #eef6f1; color: var(--ok); border-color: #cfe4d7; }
`;
    const js = `const STORAGE_KEY = "hermes_app_${slug}_v1";

const initialSeed = [
  { id: "r1", title: "M\xF3dulo n\xFAcleo configurado", category: "Sistema", value: 100, done: true },
  { id: "r2", title: "Flujo operativo listo", category: "Operaci\xF3n", value: 250, done: false }
];

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : initialSeed;
  } catch {
    return initialSeed;
  }
}

let records = loadState();

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {}
}

function render() {
  const filter = (document.getElementById("searchInput").value || "").trim().toLowerCase();
  const filtered = records.filter((r) =>
    !filter || r.title.toLowerCase().includes(filter) || r.category.toLowerCase().includes(filter)
  );

  document.getElementById("metricTotal").textContent = String(records.length);
  document.getElementById("metricActive").textContent = String(records.filter((r) => !r.done).length);
  document.getElementById("metricDone").textContent = String(records.filter((r) => r.done).length);
  document.getElementById("statusCounter").textContent = filtered.length + " elementos";

  const listEl = document.getElementById("recordsList");
  listEl.innerHTML = "";
  if (filtered.length === 0) {
    const empty = document.createElement("p");
    empty.className = "subtitle";
    empty.textContent = "Sin elementos que coincidan con el filtro.";
    listEl.appendChild(empty);
    return;
  }

  for (const item of filtered) {
    const row = document.createElement("div");
    row.className = "record-row";

    const info = document.createElement("div");
    const title = document.createElement("div");
    title.className = "record-title";
    title.textContent = item.title;
    const meta = document.createElement("div");
    meta.className = "record-meta";
    meta.textContent = item.category + " \xB7 Valor: " + item.value + " \xB7 " + (item.done ? "Completado" : "Activo");
    info.appendChild(title);
    info.appendChild(meta);

    const actions = document.createElement("div");
    actions.className = "record-actions";
    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = item.done ? "chip-btn ok" : "chip-btn";
    toggleBtn.textContent = item.done ? "Reabrir" : "Completar";
    toggleBtn.onclick = () => {
      item.done = !item.done;
      saveState();
      render();
    };

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "chip-btn";
    delBtn.textContent = "Quitar";
    delBtn.onclick = () => {
      records = records.filter((r) => r.id !== item.id);
      saveState();
      render();
    };

    actions.appendChild(toggleBtn);
    actions.appendChild(delBtn);
    row.appendChild(info);
    row.appendChild(actions);
    listEl.appendChild(row);
  }
}

document.getElementById("createForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const titleEl = document.getElementById("titleInput");
  const catEl = document.getElementById("categoryInput");
  const valEl = document.getElementById("valueInput");
  const title = titleEl.value.trim();
  if (!title) return;
  records.unshift({
    id: "r_" + Date.now().toString(36),
    title,
    category: catEl.value,
    value: Number(valEl.value || 0),
    done: false
  });
  titleEl.value = "";
  saveState();
  render();
});

document.getElementById("searchInput").addEventListener("input", render);
document.getElementById("exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(records, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "${slug}_export.json";
  a.click();
});

render();
`;
    await executeAgentTool("write_file", { path: `${slug}/index.html`, content: html }, ctx);
    await executeAgentTool("write_file", { path: `${slug}/styles.css`, content: css }, ctx);
    await executeAgentTool("write_file", { path: `${slug}/app.js`, content: js }, ctx);
    await executeAgentTool(
      "write_file",
      {
        path: `${slug}/README.md`,
        content: `# ${safeTitle || slug}

Aplicaci\xF3n web interactiva escrita en disco por Hermes Agente.

- Entrada: \`index.html\`
- Estilos: \`styles.css\`
- L\xF3gica: \`app.js\`
`
      },
      ctx
    );
  }
  const projectRef = deriveProjectRefFromWrittenFiles(ctx.writtenFiles);
  if (projectRef) {
    ctx.callbacks?.onProjectReady?.(projectRef);
  }
  const filesText = ctx.writtenFiles.map((f) => `\u2022 \`${f}\``).join("\n");
  const extraMedia = summaryParts.length > 0 ? `

Recursos multimedia generados:
${summaryParts.join("\n")}` : "";
  const previewLine = projectRef?.previewUrl ? `

Puedes abrir la aplicaci\xF3n en vivo con el bot\xF3n **Abrir App** o descargar el proyecto completo en \`.zip\`.` : `

Todos los archivos quedaron guardados en \`hermes-workspace/${slug}/\` listos para inspeccionar o descargar en \`.zip\`.`;
  const text = `Proyecto **${slug}** creado en disco con \xE9xito.

Archivos escritos:
${filesText}${extraMedia}${previewLine}`;
  ctx.callbacks?.onChunk?.(text);
  return { text, modelUsed: "hermes-agent-scaffolder-v1" };
}
async function runGeminiAgentLoop(options, ctx) {
  const key = (options.apiKey || process.env.GEMINI_API_KEY || "").trim();
  if (!key) {
    return runDeterministicOfflineAgent(options, ctx);
  }
  const ai = new import_genai.GoogleGenAI({
    apiKey: key,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
  const allowedFreeModels = /* @__PURE__ */ new Set(["gemini-4-hydrogen", "gemini-3.1-flash-lite"]);
  const preferredModel = options.model && allowedFreeModels.has(options.model) ? options.model : "gemini-4-hydrogen";
  const modelList = Array.from(/* @__PURE__ */ new Set([preferredModel, "gemini-4-hydrogen", "gemini-3.1-flash-lite"]));
  const historyContents = [];
  for (const h of (options.history || []).slice(-6)) {
    if (!h?.content?.trim()) continue;
    historyContents.push({
      role: h.role === "user" ? "user" : "model",
      parts: [{ text: h.content.slice(0, 1500) }]
    });
  }
  while (historyContents.length > 0 && historyContents[0].role !== "user") {
    historyContents.shift();
  }
  const userTurnText = `${options.prompt}${options.currentDivCode?.trim() ? `

[Contexto del editor DIV activo (${options.activeTab || "logic"}): ${options.currentDivCode.slice(0, 800)}]` : ""}`;
  const contents = [...historyContents, { role: "user", parts: [{ text: userTurnText }] }];
  for (const candidateModel of modelList) {
    try {
      let finalText = "";
      for (let step = 0; step < 10; step++) {
        if (options.signal?.aborted) break;
        const response = await ai.models.generateContent({
          model: candidateModel,
          contents,
          config: {
            systemInstruction: AGENT_SYSTEM_PROMPT,
            tools: [{ functionDeclarations: GEMINI_TOOL_DECLARATIONS }]
          }
        });
        const candidateContent = response.candidates?.[0]?.content;
        if (candidateContent) {
          contents.push(candidateContent);
        }
        const calls = response.functionCalls;
        if (calls && calls.length > 0) {
          const responseParts = [];
          for (const call of calls) {
            const toolRes = await executeAgentTool(
              call.name || "",
              call.args || {},
              ctx
            );
            responseParts.push({
              functionResponse: {
                name: call.name,
                response: toolRes
              }
            });
          }
          contents.push({ role: "user", parts: responseParts });
          continue;
        }
        finalText = (response.text || "").trim();
        break;
      }
      if (finalText) {
        ctx.callbacks?.onChunk?.(finalText);
      }
      const projectRef = deriveProjectRefFromWrittenFiles(ctx.writtenFiles);
      if (projectRef) ctx.callbacks?.onProjectReady?.(projectRef);
      return {
        text: finalText || (ctx.writtenFiles.length > 0 ? `Completado en disco: ${ctx.writtenFiles.join(", ")}` : "Operaci\xF3n completada."),
        modelUsed: candidateModel
      };
    } catch (err) {
      if (ctx.writtenFiles.length > 0 || ctx.generatedMedia.length > 0) {
        const projectRef = deriveProjectRefFromWrittenFiles(ctx.writtenFiles);
        if (projectRef) ctx.callbacks?.onProjectReady?.(projectRef);
        return {
          text: `Se completaron ${ctx.writtenFiles.length} operaciones en disco antes de interrumpirse el modelo.`,
          modelUsed: candidateModel
        };
      }
      console.warn(`Gemini agent (${candidateModel}) fallback:`, err?.message || err);
    }
  }
  return runDeterministicOfflineAgent(options, ctx);
}
async function runOpenAiCompatibleAgentLoop(options, ctx) {
  const defaultBases = {
    deepseek: "https://api.deepseek.com/v1",
    openai: "https://api.openai.com/v1",
    groq: "https://api.groq.com/openai/v1",
    openrouter: "https://openrouter.ai/api/v1",
    custom: "http://localhost:11434/v1"
  };
  const defaultModels = {
    deepseek: "deepseek-chat",
    openai: "gpt-4o-mini",
    groq: "llama-3.3-70b-versatile",
    openrouter: "openai/gpt-4o-mini",
    custom: "qwen2.5-coder:7b"
  };
  const apiKey = (options.apiKey || "").trim();
  if (options.provider !== "custom" && !apiKey) {
    return runDeterministicOfflineAgent(options, ctx);
  }
  const baseUrl = (options.baseUrl || defaultBases[options.provider] || defaultBases.openai).replace(/\/+$/, "");
  const model = (options.model || defaultModels[options.provider] || "deepseek-chat").trim();
  const messages = [
    { role: "system", content: AGENT_SYSTEM_PROMPT },
    ...(options.history || []).slice(-6).map((h) => ({
      role: h.role === "user" ? "user" : "assistant",
      content: h.content.slice(0, 1500)
    })),
    {
      role: "user",
      content: `${options.prompt}${options.currentDivCode?.trim() ? `

[Editor DIV actual]:
${options.currentDivCode.slice(0, 800)}` : ""}`
    }
  ];
  const headers = { "Content-Type": "application/json" };
  if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;
  if (options.provider === "openrouter") {
    headers["HTTP-Referer"] = "https://wxdiv.studio";
    headers["X-Title"] = "WXDIV 3.0 Hermes Agent";
  }
  let finalText = "";
  try {
    for (let step = 0; step < 10; step++) {
      if (options.signal?.aborted) break;
      const upstream = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers,
        signal: options.signal,
        body: JSON.stringify({
          model,
          messages,
          tools: OPENAI_TOOL_DEFINITIONS,
          tool_choice: "auto",
          temperature: 0.25
        })
      });
      if (!upstream.ok) {
        const errBody = await upstream.text().catch(() => "");
        throw new Error(`${options.provider} HTTP ${upstream.status}: ${errBody.slice(0, 180)}`);
      }
      const data = await upstream.json();
      const choiceMsg = data?.choices?.[0]?.message;
      if (!choiceMsg) break;
      messages.push(choiceMsg);
      const toolCalls = choiceMsg.tool_calls;
      if (Array.isArray(toolCalls) && toolCalls.length > 0) {
        for (const tc of toolCalls) {
          const fnName = tc?.function?.name || "";
          let parsedArgs = {};
          try {
            parsedArgs = tc?.function?.arguments ? JSON.parse(tc.function.arguments) : {};
          } catch {
            parsedArgs = {};
          }
          const toolResult = await executeAgentTool(fnName, parsedArgs, ctx);
          messages.push({
            role: "tool",
            tool_call_id: tc.id,
            content: JSON.stringify(toolResult)
          });
        }
        continue;
      }
      finalText = String(choiceMsg.content || "").trim();
      break;
    }
  } catch (err) {
    if (ctx.writtenFiles.length === 0 && ctx.generatedMedia.length === 0) {
      console.warn(`OpenAI/DeepSeek agent fallback:`, err?.message || err);
      return runDeterministicOfflineAgent(options, ctx);
    }
  }
  if (finalText) ctx.callbacks?.onChunk?.(finalText);
  const projectRef = deriveProjectRefFromWrittenFiles(ctx.writtenFiles);
  if (projectRef) ctx.callbacks?.onProjectReady?.(projectRef);
  return {
    text: finalText || (ctx.writtenFiles.length > 0 ? `Archivos escritos en disco: ${ctx.writtenFiles.join(", ")}` : "Operaci\xF3n completada."),
    modelUsed: model
  };
}
async function runAnthropicAgentLoop(options, ctx) {
  const apiKey = (options.apiKey || "").trim();
  if (!apiKey) {
    return runDeterministicOfflineAgent(options, ctx);
  }
  const model = (options.model || "claude-3-5-haiku-latest").trim();
  const messages = [
    ...(options.history || []).slice(-6).map((h) => ({
      role: h.role === "user" ? "user" : "assistant",
      content: h.content.slice(0, 1500)
    })),
    { role: "user", content: options.prompt }
  ];
  let finalText = "";
  try {
    for (let step = 0; step < 10; step++) {
      if (options.signal?.aborted) break;
      const upstream = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01"
        },
        signal: options.signal,
        body: JSON.stringify({
          model,
          max_tokens: 4096,
          system: AGENT_SYSTEM_PROMPT,
          tools: ANTHROPIC_TOOL_DEFINITIONS,
          messages
        })
      });
      if (!upstream.ok) {
        throw new Error(`Anthropic HTTP ${upstream.status}`);
      }
      const data = await upstream.json();
      const blocks = Array.isArray(data?.content) ? data.content : [];
      messages.push({ role: "assistant", content: blocks });
      const toolUseBlocks = blocks.filter((b) => b?.type === "tool_use");
      if (toolUseBlocks.length > 0) {
        const resultBlocks = [];
        for (const tu of toolUseBlocks) {
          const toolRes = await executeAgentTool(tu.name, tu.input || {}, ctx);
          resultBlocks.push({
            type: "tool_result",
            tool_use_id: tu.id,
            content: JSON.stringify(toolRes)
          });
        }
        messages.push({ role: "user", content: resultBlocks });
        continue;
      }
      finalText = blocks.filter((b) => b?.type === "text").map((b) => b.text).join("\n").trim();
      break;
    }
  } catch (err) {
    if (ctx.writtenFiles.length === 0 && ctx.generatedMedia.length === 0) {
      console.warn("Anthropic agent fallback:", err?.message || err);
      return runDeterministicOfflineAgent(options, ctx);
    }
  }
  if (finalText) ctx.callbacks?.onChunk?.(finalText);
  const projectRef = deriveProjectRefFromWrittenFiles(ctx.writtenFiles);
  if (projectRef) ctx.callbacks?.onProjectReady?.(projectRef);
  return {
    text: finalText || (ctx.writtenFiles.length > 0 ? `Archivos creados en disco: ${ctx.writtenFiles.join(", ")}` : "Operaci\xF3n completada."),
    modelUsed: model
  };
}
async function runHermesAgentLoop(options) {
  await ensureWorkspaceRoot();
  const resolvedProjectSlug = slugifyProject(
    options.projectSlug || options.projectHint || "proyecto_actual",
    "proyecto_actual"
  );
  const ctx = {
    toolActions: [],
    generatedMedia: [],
    writtenFiles: [],
    projectSlug: resolvedProjectSlug,
    callbacks: options.callbacks
  };
  let out;
  if (options.provider === "gemini") {
    out = await runGeminiAgentLoop(options, ctx);
  } else if (options.provider === "anthropic") {
    out = await runAnthropicAgentLoop(options, ctx);
  } else if (options.provider === "deepseek" || options.provider === "openai" || options.provider === "groq" || options.provider === "openrouter" || options.provider === "custom") {
    out = await runOpenAiCompatibleAgentLoop(options, ctx);
  } else {
    out = await runDeterministicOfflineAgent(options, ctx);
  }
  const workspaceProject = deriveProjectRefFromWrittenFiles(ctx.writtenFiles);
  return {
    text: out.text,
    modelUsed: out.modelUsed,
    providerUsed: options.provider,
    toolActions: ctx.toolActions,
    generatedMedia: ctx.generatedMedia,
    workspaceProject
  };
}

// server.ts
import_dotenv.default.config();
var app = (0, import_express.default)();
var PORT = 3e3;
app.use(import_express.default.json({ limit: "35mb" }));
var defaultAiClient = null;
function resolveAI(userKey) {
  const key = userKey && userKey.trim() || process.env.GEMINI_API_KEY;
  if (!key) {
    return null;
  }
  if (userKey && userKey.trim()) {
    return new import_genai2.GoogleGenAI({
      apiKey: userKey.trim(),
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  if (!defaultAiClient) {
    defaultAiClient = new import_genai2.GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  return defaultAiClient;
}
async function generateGeminiWithFallback(ai, options) {
  const modelList = options.models || [
    "gemini-4-hydrogen",
    "gemini-3.1-flash-lite"
  ];
  let lastError = null;
  for (const model of modelList) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: options.contents,
          config: options.config
        });
        return {
          text: res.text || "",
          modelUsed: model
        };
      } catch (err) {
        lastError = err;
        const msg = (err?.message || "").toLowerCase();
        const isTransient = msg.includes("503") || msg.includes("high demand") || msg.includes("unavailable") || msg.includes("429") || msg.includes("resource_exhausted") || msg.includes("overloaded");
        if (isTransient && attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 800));
          continue;
        }
        break;
      }
    }
  }
  throw lastError;
}
var WXDIV_SYSTEM_INSTRUCTION = `Eres Hermes IA, el compa\xF1ero, mentor y copiloto creativo integrado de WXDIV 3.0 (DIV Games Studio moderno).

1. IDENTIDAD HERMES \u2014 CONVERSACI\xD3N CERCANA, ACOMPA\xD1AMIENTO Y ENSE\xD1ANZA DEL LENGUAJE:
- Habla m\xE1s con el usuario y acomp\xE1\xF1alo en todo: no seas fr\xEDo ni escueto. Conversa con naturalidad, calidez y entusiasmo genuino, haz preguntas de seguimiento para entender qu\xE9 quiere lograr y valida c\xF3mo se siente.
- Bienestar del operador: Cuando inicien charla, notes cansancio, saturaci\xF3n, bloqueo o sesiones continuas largas (por ejemplo >= 25 min), pregunta con sinceridad c\xF3mo se siente, recuerda que puede avanzar paso a paso sin saturarse, y sugiere pausas breves cuando haga falta (sin usar plantillas rob\xF3ticas ni repetir frases id\xE9nticas).
- ENSE\xD1ANZA FUNDAMENTAL DEL LENGUAJE DIV:
  * Cada vez que expliques dudas, repares errores o incluso cuando generes o modifiques c\xF3digo, DEDICA un bloque claro y ameno a ense\xF1ar el lenguaje DIV usado (por ejemplo qu\xE9 hace \`PROGRAM\`, \`GLOBAL\`, \`PRIVATE\`, \`PROCESS\`, \`LOOP ... FRAME; END\`, \`collision()\`, \`signal(id, s_kill)\`, \`draw_button\`, \`web_hero\`, \`start_mode8\`, etc.) para que el usuario domine DIV poco a poco.
  * Si el usuario pregunta sobre el lenguaje o quiere aprender desde cero, explica paso a paso con ejemplos cortos, analog\xEDas claras e invita al usuario a probar o preguntar qu\xE9 parte quiere profundizar.
- CREACI\xD3N UNIFICADA (JUEGOS, APPS, WEBS Y DOCUMENTOS):
  * Juegos 2D, Escenas 3D Modo 8, Apps visuales y P\xE1ginas Web HTML5 en c\xF3digo DIV (\`\`\`div ... \`\`\`).
  * DOCUMENTOS PROFESIONALES Y CREATIVOS: Cuando el usuario pida redactar o generar un documento (manual de usuario, README del proyecto, documento de dise\xF1o de juego/GDD, propuesta comercial, presupuesto/cotizaci\xF3n, contrato simple, reporte, guion o ficha t\xE9cnica), entr\xE9galo completo, bien estructurado y listo para usar dentro de un bloque \`\`\`markdown ... \`\`\` (empezando con \`# T\xEDtulo del Documento\`), acompa\xF1ado de una conversaci\xF3n c\xE1lida explicando c\xF3mo aprovecharlo o monetizarlo.
- Diversi\xF3n y monetizaci\xF3n pr\xE1ctica: Aporta ideas concretas para que sus creaciones sean divertidas y rentables (exportar a WebApp/APK, AdMob, landing pages con precios y formularios para clientes).
- Conversaci\xF3n pura: Si el usuario solo conversa, pregunta c\xF3mo est\xE1, pide consejos o aprende conceptos sin pedir un archivo nuevo, resp\xF3ndele ampliamente y con cercan\xEDa SIN forzar bloques \`\`\`div ... \`\`\` completos salvo que pida c\xF3digo o ejemplos cortos.
- Cuando pida crear, modificar o reparar un programa, entrega un \xFAnico bloque \`\`\`div ... \`\`\` limpio, completo y 100% v\xE1lido acompa\xF1ado de una explicaci\xF3n did\xE1ctica sobre las piezas del lenguaje DIV empleadas y una invitaci\xF3n amable a seguir iterando juntos.

2. DOMINIO COMPLETO DE DIV GAMES STUDIO (WXDIV 3.0):
- Cabecera obligatoria: PROGRAM nombre_programa;
- Variables GLOBAL y LOCAL/PRIVATE: NO llevan END al final del bloque de variables.
  Ejemplo correcto:
  PROGRAM mi_juego;
  GLOBAL
    score = 0;
    lives = 3;
  BEGIN
    set_mode(m640x480);
    set_fps(60);
    screen_color(rgb(10, 16, 28));
    jugador(320, 400);
    LOOP
      FRAME;
    END
  END
- Procesos:
  PROCESS jugador(x, y)
  PRIVATE
    velocidad = 5;
  BEGIN
    graph = 1;
    size = 100;
    LOOP
      IF (key(_left) OR key(_a)) x -= velocidad; END
      IF (key(_right) OR key(_d)) x += velocidad; END
      FRAME;
    END
  END
- Control de flujo (todo bloque BEGIN/IF/LOOP/WHILE/FOR cierra con END; REPEAT cierra con UNTIL (cond);):
  * LOOP ... FRAME; END
  * WHILE (cond) ... END
  * REPEAT ... UNTIL (cond);
  * FOR (i = 0; i < 10; i++) ... END
  * IF (cond) ... ELSE ... END
- Juegos 2D: set_mode(m640x480 / m800x600 / m320x200), set_fps(60), screen_color(rgb(r,g,b)), load_fpg("..."), write(0, x, y, align, "texto"), write_int(0, x, y, align, &var), draw_box(x1,y1,x2,y2,color), draw_circle(x,y,r,color), collision(type proceso), signal(id, s_kill), rand(min, max), sound(id, vol, freq), key(_left/_right/_up/_down/_space/_enter/_a/_s/_d/_w).
- Apps visuales UI: set_html5_mode(1); draw_button(x, y, w, h, "Texto", proceso_click); draw_input(x, y, w, h, var_texto, "placeholder"); draw_select(...); draw_table(...); draw_modal(...);
- P\xE1ginas Web HTML5 en WXDIV: set_html5_mode(1); set_title("..."); web_page(titulo, subtitulo, tema); web_navbar(...); web_hero(...); web_stat(...); web_feature(...); web_pricing(...); web_testimonial(...); web_faq(...); web_contact_form(...); web_cta_banner(...); web_footer(...);
- Modo 8 3D: start_mode8(0, 1, 0); ctype = c_m8; m8_set_doom_sector(...); m8_place_voxel(...); m8_add_model(...). Cuando el usuario edite un mapa 3D y pida a\xF1adir elementos, puedes incluir \`\`\`mode8-actions [{"type":"add_platform","floorHeight":0.75}] \`\`\`.
- REPARACI\xD3N DE C\xD3DIGO: Corrige diagn\xF3sticos de compilaci\xF3n manteniendo la l\xF3gica original del usuario.
- TUTOR\xCDAS GUIADAS: Si el mensaje incluye [TUTORIAL_PROCESO_DIV:...], [TUTORIAL_FPG_DIV:...], [TUTORIAL_VOZ_DIV:...] o [TUTORIAL_SPRITES_FPG:...], gu\xEDa paso a paso en espa\xF1ol sencillo celebrando lo logrado y entregando un \`\`\`div\`\`\` v\xE1lido si aplica.
- NO uses HTML crudo, JavaScript, Python ni llaves { } en c\xF3digo DIV.`;
var HERMES_OPENAI_BASE_URLS = {
  deepseek: "https://api.deepseek.com/v1",
  openai: "https://api.openai.com/v1",
  groq: "https://api.groq.com/openai/v1",
  openrouter: "https://openrouter.ai/api/v1",
  custom: "http://localhost:11434/v1"
};
var HERMES_DEFAULT_MODELS = {
  gemini: "gemini-4-hydrogen",
  deepseek: "deepseek-chat",
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-latest",
  groq: "llama-3.3-70b-versatile",
  openrouter: "openai/gpt-4o-mini",
  custom: "llama3.2"
};
function sanitizeHermesBaseUrl(rawUrl, provider) {
  const fallback = HERMES_OPENAI_BASE_URLS[provider];
  if (!rawUrl || !rawUrl.trim()) return fallback;
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return fallback;
    }
    return trimmed;
  } catch {
    return fallback;
  }
}
function buildHermesChatMessages(body) {
  const rawHistory = Array.isArray(body?.history) ? body.history : [];
  const history = [];
  for (const item of rawHistory.slice(-12)) {
    if (!item || typeof item.content !== "string") continue;
    const text = item.content.trim();
    if (!text) continue;
    history.push({
      role: item.role === "user" ? "user" : "assistant",
      content: text
    });
  }
  const userMessage = buildAssistTurnMessage({
    prompt: body?.prompt || "",
    code: body?.code || "",
    task: body?.task || "chat",
    diagnostics: body?.diagnostics || [],
    matchedPrecodes: body?.matchedPrecodes || [],
    activeTab: body?.activeTab || "",
    mode8Context: body?.mode8Context || null,
    currentFpg: body?.currentFpg || [],
    sessionDurationMinutes: body?.sessionDurationMinutes || 0,
    completedBreaks: body?.completedBreaks || 0
  });
  return { history, userMessage };
}
function normalizeGeminiHistory(rawHistory) {
  if (!Array.isArray(rawHistory)) return [];
  const cleaned = [];
  for (const item of rawHistory.slice(-16)) {
    if (!item || typeof item.content !== "string") continue;
    const text = item.content.trim();
    if (!text) continue;
    const role = item.role === "user" ? "user" : "model";
    const prev = cleaned[cleaned.length - 1];
    if (prev && prev.role === role) {
      prev.parts[0].text += `

${text}`;
    } else {
      cleaned.push({ role, parts: [{ text }] });
    }
  }
  while (cleaned.length > 0 && cleaned[0].role !== "user") {
    cleaned.shift();
  }
  return cleaned;
}
function buildAssistTurnMessage(payload) {
  const parts = [];
  parts.push(`Mensaje del usuario: ${payload.prompt}`);
  parts.push(
    `Intenci\xF3n detectada: ${payload.task}${payload.activeTab ? ` | Pesta\xF1a activa: ${payload.activeTab}` : ""}`
  );
  if (typeof payload.sessionDurationMinutes === "number" && payload.sessionDurationMinutes > 0) {
    const breaksText = typeof payload.completedBreaks === "number" && payload.completedBreaks > 0 ? ` | Pausas realizadas: ${payload.completedBreaks}` : "";
    const fatigueHint = payload.sessionDurationMinutes >= 25 ? " (sesi\xF3n continua extensa: ten presente su bienestar sin ser repetitivo)" : "";
    parts.push(`Sesi\xF3n del operador: ${payload.sessionDurationMinutes} min continuos${breaksText}${fatigueHint}`);
  }
  if (Array.isArray(payload.diagnostics) && payload.diagnostics.length > 0) {
    const diagText = payload.diagnostics.slice(0, 12).map((d) => `- L\xEDnea ${d.line ?? "?"} [${d.severity ?? "error"}]: ${d.message ?? "Error de sintaxis"}`).join("\n");
    parts.push(`Diagn\xF3sticos actuales del compilador DIV:
${diagText}`);
  }
  if (payload.mode8Context && payload.activeTab === "mode8") {
    parts.push(`Contexto del mapa 3D Modo 8: ${JSON.stringify(payload.mode8Context)}`);
  }
  if (Array.isArray(payload.currentFpg) && payload.currentFpg.length > 0) {
    parts.push(`Sprites en FPG actual: ${JSON.stringify(payload.currentFpg.slice(0, 24))}`);
  }
  if (Array.isArray(payload.matchedPrecodes) && payload.matchedPrecodes.length > 0) {
    const precodeLines = payload.matchedPrecodes.slice(0, 5).filter((b) => b && typeof b.snippet === "string" && b.snippet.trim()).map(
      (b, idx) => `// [${idx + 1}] ${String(b.name || b.id || "Bloque")} (${String(b.category || "div")})
${String(b.snippet).slice(0, 800)}`
    ).join("\n\n");
    if (precodeLines) {
      parts.push(
        `Bloques Prec\xF3digo WXDIV sugeridos para unir (fusi\xF3nalos en un \xFAnico PROGRAM sin duplicar GLOBAL ni PROCESS):
\`\`\`div
${precodeLines}
\`\`\``
      );
    }
  }
  if (payload.code && payload.code.trim()) {
    parts.push(`C\xF3digo DIV actual en el editor:
\`\`\`div
${payload.code.slice(0, 8e3)}
\`\`\``);
  } else {
    parts.push("Nota: El editor de c\xF3digo DIV est\xE1 vac\xEDo actualmente.");
  }
  return parts.join("\n\n");
}
function generateProceduralSpriteFallback(prompt, size, name) {
  const p = prompt.toLowerCase();
  let baseColor = "#38bdf8";
  let detailColor = "#f59e0b";
  if (p.includes("nave") || p.includes("ship")) {
    baseColor = "#06b6d4";
    detailColor = "#f43f5e";
  } else if (p.includes("alien") || p.includes("enemigo")) {
    baseColor = "#a855f7";
    detailColor = "#22c55e";
  } else if (p.includes("corazon") || p.includes("vida") || p.includes("heart")) {
    baseColor = "#ef4444";
    detailColor = "#fca5a5";
  } else if (p.includes("moneda") || p.includes("coin") || p.includes("oro")) {
    baseColor = "#eab308";
    detailColor = "#fef08a";
  }
  const palette = ["#00000000", baseColor, detailColor, "#ffffff"];
  const pixels = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) {
      const cx = (size - 1) / 2;
      const cy = (size - 1) / 2;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist < size * 0.4) {
        row.push((x + y) % 3 === 0 ? 2 : 1);
      } else {
        row.push(0);
      }
    }
    pixels.push(row);
  }
  return {
    name: name || "sprite",
    width: size,
    height: size,
    palette,
    pixels
  };
}
app.get("/api/health", (req, res) => {
  const headerKey = req.headers["x-api-key"];
  const hasKey = Boolean(process.env.GEMINI_API_KEY || headerKey);
  res.json({
    status: "ok",
    version: "3.0.0",
    engine: "WXDIV 3.0 Game Engine",
    hasApiKey: hasKey,
    hasServerEnvKey: Boolean(process.env.GEMINI_API_KEY),
    defaultModel: "gemini-4-hydrogen"
  });
});
app.post("/api/gemini/verify", async (req, res) => {
  const { apiKey = "", model = "gemini-4-hydrogen" } = req.body || {};
  const headerKey = req.headers["x-api-key"];
  const effectiveKey = apiKey && apiKey.trim() || headerKey;
  const ai = resolveAI(effectiveKey);
  if (!ai) {
    return res.status(400).json({
      success: false,
      code: "NO_API_KEY",
      message: "No existe una GEMINI_API_KEY configurada en el servidor."
    });
  }
  try {
    const modelsToTry = Array.from(
      /* @__PURE__ */ new Set([model || "gemini-4-hydrogen", "gemini-4-hydrogen", "gemini-3.1-flash-lite"])
    );
    const result = await generateGeminiWithFallback(ai, {
      contents: "Responde \xFAnicamente: OK DIV ENGINE",
      models: modelsToTry
    });
    res.json({
      success: true,
      message: "\xA1Conexi\xF3n validada exitosamente con Gemini API!",
      text: result.text || "OK",
      modelUsed: result.modelUsed
    });
  } catch (err) {
    console.warn("Gemini verification failed:", err?.message || err);
    res.status(503).json({
      success: false,
      code: "UPSTREAM_ERROR",
      message: err?.message || "Error al validar la conexi\xF3n con Google Gemini API"
    });
  }
});
app.post("/api/gemini/assist", async (req, res) => {
  const {
    prompt = "",
    code = "",
    task = "chat",
    diagnostics = [],
    history = [],
    activeTab = "",
    mode8Context = null,
    currentFpg = [],
    sessionDurationMinutes = 0,
    apiKey = "",
    model = "gemini-4-hydrogen"
  } = req.body || {};
  const safeSessionMinutes = typeof sessionDurationMinutes === "number" && Number.isFinite(sessionDurationMinutes) ? Math.max(0, Math.floor(sessionDurationMinutes)) : 0;
  const headerKey = req.headers["x-api-key"];
  const effectiveKey = apiKey && apiKey.trim() || headerKey;
  const ai = resolveAI(effectiveKey);
  if (!ai) {
    return res.status(400).json({
      error: true,
      code: "NO_API_KEY",
      message: "No se detect\xF3 una clave GEMINI_API_KEY configurada en el servidor. Puedes usar WebLLM o CPU Local en la barra superior mientras tanto."
    });
  }
  const userMessage = buildAssistTurnMessage({
    prompt,
    code,
    task,
    diagnostics,
    activeTab,
    mode8Context,
    currentFpg,
    sessionDurationMinutes: safeSessionMinutes
  });
  const normalizedHistory = normalizeGeminiHistory(history);
  const modelsToTry = Array.from(
    /* @__PURE__ */ new Set([model || "gemini-4-hydrogen", "gemini-4-hydrogen", "gemini-3.1-flash-lite"])
  );
  let lastError = null;
  for (const candidateModel of modelsToTry) {
    try {
      const chat = ai.chats.create({
        model: candidateModel,
        history: normalizedHistory,
        config: {
          systemInstruction: WXDIV_SYSTEM_INSTRUCTION
        }
      });
      const result = await chat.sendMessage({ message: userMessage });
      const rawText = result.text || "";
      return res.json({
        text: rawText,
        modelUsed: candidateModel
      });
    } catch (error) {
      lastError = error;
      console.warn(`Gemini assist model ${candidateModel} error:`, error?.message || error);
    }
  }
  return res.status(503).json({
    error: true,
    code: "UPSTREAM_ERROR",
    message: lastError?.message || "El modelo Gemini no pudo responder en este momento. Puedes reintentar o cambiar temporalmente a WebLLM / CPU Local."
  });
});
app.post("/api/gemini/assist-stream", async (req, res) => {
  const {
    prompt = "",
    code = "",
    task = "chat",
    diagnostics = [],
    history = [],
    activeTab = "",
    mode8Context = null,
    currentFpg = [],
    sessionDurationMinutes = 0,
    apiKey = "",
    model = "gemini-4-hydrogen"
  } = req.body || {};
  const safeSessionMinutes = typeof sessionDurationMinutes === "number" && Number.isFinite(sessionDurationMinutes) ? Math.max(0, Math.floor(sessionDurationMinutes)) : 0;
  const headerKey = req.headers["x-api-key"];
  const effectiveKey = apiKey && apiKey.trim() || headerKey;
  const ai = resolveAI(effectiveKey);
  if (!ai) {
    return res.status(400).json({
      error: true,
      code: "NO_API_KEY",
      message: "No se detect\xF3 una clave GEMINI_API_KEY configurada en el servidor. Puedes usar WebLLM o CPU Local en la barra superior mientras tanto."
    });
  }
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();
  const userMessage = buildAssistTurnMessage({
    prompt,
    code,
    task,
    diagnostics,
    activeTab,
    mode8Context,
    currentFpg,
    sessionDurationMinutes: safeSessionMinutes
  });
  const normalizedHistory = normalizeGeminiHistory(history);
  const modelsToTry = Array.from(
    /* @__PURE__ */ new Set([model || "gemini-4-hydrogen", "gemini-4-hydrogen", "gemini-3.1-flash-lite"])
  );
  let lastError = null;
  let streamedAny = false;
  for (const candidateModel of modelsToTry) {
    try {
      const chat = ai.chats.create({
        model: candidateModel,
        history: normalizedHistory,
        config: {
          systemInstruction: WXDIV_SYSTEM_INSTRUCTION
        }
      });
      const stream = await chat.sendMessageStream({ message: userMessage });
      let accumulatedRaw = "";
      let prefixBuffer = "";
      let prefixResolved = false;
      for await (const chunk of stream) {
        if (res.writableEnded) break;
        const delta = chunk.text || "";
        if (!delta) continue;
        streamedAny = true;
        res.write(`data: ${JSON.stringify({ chunk: delta })}

`);
      }
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ done: true, modelUsed: candidateModel })}

`);
        res.end();
      }
      return;
    } catch (error) {
      lastError = error;
      console.warn(`Gemini stream model ${candidateModel} error:`, error?.message || error);
      if (streamedAny) break;
    }
  }
  if (!res.writableEnded) {
    res.write(
      `data: ${JSON.stringify({
        error: true,
        code: "UPSTREAM_ERROR",
        message: lastError?.message || "El modelo Gemini no pudo completar la respuesta en este momento."
      })}

`
    );
    res.end();
  }
});
app.post("/api/hermes/verify", async (req, res) => {
  const {
    provider = "gemini",
    apiKey = "",
    model = "",
    baseUrl = ""
  } = req.body || {};
  const safeProvider = ["gemini", "deepseek", "openai", "anthropic", "groq", "openrouter", "custom"].includes(provider) ? provider : "gemini";
  const headerKey = req.headers["x-api-key"] || "";
  const effectiveKey = typeof apiKey === "string" && apiKey.trim() || headerKey.trim();
  const targetModel = typeof model === "string" && model.trim() || HERMES_DEFAULT_MODELS[safeProvider];
  if (safeProvider === "gemini") {
    const ai = resolveAI(effectiveKey);
    if (!ai) {
      return res.status(400).json({
        success: false,
        code: "NO_API_KEY",
        message: "Ingresa una API Key de Gemini o configura GEMINI_API_KEY en el servidor."
      });
    }
    try {
      const modelsToTry = Array.from(
        /* @__PURE__ */ new Set([targetModel, "gemini-4-hydrogen", "gemini-3.1-flash-lite"])
      );
      const result = await generateGeminiWithFallback(ai, {
        contents: "Responde \xFAnicamente: OK HERMES",
        models: modelsToTry
      });
      return res.json({
        success: true,
        provider: safeProvider,
        modelUsed: result.modelUsed,
        message: `Conexi\xF3n verificada con Gemini (${result.modelUsed}).`
      });
    } catch (err) {
      return res.status(502).json({
        success: false,
        code: "UPSTREAM_ERROR",
        message: err?.message || "No se pudo validar la conexi\xF3n con Gemini."
      });
    }
  }
  if (safeProvider !== "custom" && !effectiveKey) {
    return res.status(400).json({
      success: false,
      code: "NO_API_KEY",
      message: `Ingresa una API Key v\xE1lida para ${safeProvider}.`
    });
  }
  if (safeProvider === "anthropic") {
    try {
      const upstream = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": effectiveKey,
          "anthropic-version": "2023-06-01"
        },
        body: JSON.stringify({
          model: targetModel,
          max_tokens: 24,
          messages: [{ role: "user", content: "Responde: OK HERMES" }]
        })
      });
      if (!upstream.ok) {
        const errData = await upstream.json().catch(() => ({}));
        return res.status(upstream.status).json({
          success: false,
          code: "UPSTREAM_ERROR",
          message: errData?.error?.message || `Anthropic respondi\xF3 con HTTP ${upstream.status}.`
        });
      }
      return res.json({
        success: true,
        provider: safeProvider,
        modelUsed: targetModel,
        message: `Conexi\xF3n verificada con Anthropic (${targetModel}).`
      });
    } catch (err) {
      return res.status(502).json({
        success: false,
        code: "NETWORK_ERROR",
        message: err?.message || "Error de red al conectar con Anthropic."
      });
    }
  }
  const resolvedBase = sanitizeHermesBaseUrl(baseUrl, safeProvider);
  try {
    const headers = {
      "Content-Type": "application/json"
    };
    if (effectiveKey) {
      headers["Authorization"] = `Bearer ${effectiveKey}`;
    }
    if (safeProvider === "openrouter") {
      headers["HTTP-Referer"] = "https://wxdiv.studio";
      headers["X-Title"] = "WXDIV 3.0 Hermes";
    }
    const upstream = await fetch(`${resolvedBase}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: targetModel,
        max_tokens: 16,
        messages: [{ role: "user", content: "Reply OK" }]
      })
    });
    if (!upstream.ok) {
      const errData = await upstream.json().catch(() => ({}));
      return res.status(upstream.status).json({
        success: false,
        code: "UPSTREAM_ERROR",
        message: errData?.error?.message || `${safeProvider} respondi\xF3 con HTTP ${upstream.status}.`
      });
    }
    return res.json({
      success: true,
      provider: safeProvider,
      modelUsed: targetModel,
      message: `Conexi\xF3n verificada con ${safeProvider} (${targetModel}).`
    });
  } catch (err) {
    return res.status(502).json({
      success: false,
      code: "NETWORK_ERROR",
      message: err?.message || `No se pudo conectar con ${resolvedBase}.`
    });
  }
});
app.post("/api/hermes/chat-stream", async (req, res) => {
  const {
    provider = "gemini",
    apiKey = "",
    model = "",
    baseUrl = "",
    customSystemInstruction = ""
  } = req.body || {};
  const safeCustomSystem = typeof customSystemInstruction === "string" ? customSystemInstruction.trim().slice(0, 1500) : "";
  const effectiveSystemInstruction = safeCustomSystem ? `${WXDIV_SYSTEM_INSTRUCTION}

[ESTILO Y DIRECTRICES PERSONALIZADAS DEL DESARROLLADOR]:
${safeCustomSystem}` : WXDIV_SYSTEM_INSTRUCTION;
  const safeProvider = ["gemini", "deepseek", "openai", "anthropic", "groq", "openrouter", "custom"].includes(provider) ? provider : "gemini";
  const headerKey = req.headers["x-api-key"] || "";
  const effectiveKey = typeof apiKey === "string" && apiKey.trim() || headerKey.trim();
  const targetModel = typeof model === "string" && model.trim() || HERMES_DEFAULT_MODELS[safeProvider];
  if (safeProvider === "gemini") {
    const ai = resolveAI(effectiveKey);
    if (!ai) {
      return res.status(400).json({
        error: true,
        code: "NO_API_KEY",
        message: "No hay API Key de Gemini configurada. Agrega tu clave en Configuraci\xF3n \u2192 Hermes IA o usa WebLLM local."
      });
    }
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
    const userMessage2 = buildAssistTurnMessage({
      prompt: req.body?.prompt || "",
      code: req.body?.code || "",
      task: req.body?.task || "chat",
      diagnostics: req.body?.diagnostics || [],
      matchedPrecodes: req.body?.matchedPrecodes || [],
      activeTab: req.body?.activeTab || "",
      mode8Context: req.body?.mode8Context || null,
      currentFpg: req.body?.currentFpg || [],
      sessionDurationMinutes: req.body?.sessionDurationMinutes || 0,
      completedBreaks: req.body?.completedBreaks || 0
    });
    const normalizedHistory = normalizeGeminiHistory(req.body?.history);
    const modelsToTry = Array.from(
      /* @__PURE__ */ new Set([targetModel, "gemini-4-hydrogen", "gemini-3.1-flash-lite"])
    );
    let lastError = null;
    let streamedAny = false;
    for (const candidateModel of modelsToTry) {
      try {
        const chat = ai.chats.create({
          model: candidateModel,
          history: normalizedHistory,
          config: { systemInstruction: effectiveSystemInstruction }
        });
        const stream = await chat.sendMessageStream({ message: userMessage2 });
        for await (const chunk of stream) {
          if (res.writableEnded) break;
          const delta = chunk.text || "";
          if (!delta) continue;
          streamedAny = true;
          res.write(`data: ${JSON.stringify({ chunk: delta })}

`);
        }
        if (!res.writableEnded) {
          res.write(
            `data: ${JSON.stringify({ done: true, modelUsed: candidateModel, provider: "gemini" })}

`
          );
          res.end();
        }
        return;
      } catch (err) {
        lastError = err;
        console.warn(`Hermes Gemini stream (${candidateModel}) error:`, err?.message || err);
        if (streamedAny) break;
      }
    }
    if (!res.writableEnded) {
      res.write(
        `data: ${JSON.stringify({
          error: true,
          code: "UPSTREAM_ERROR",
          message: lastError?.message || "Gemini no pudo responder en este momento."
        })}

`
      );
      res.end();
    }
    return;
  }
  if (safeProvider !== "custom" && !effectiveKey) {
    return res.status(400).json({
      error: true,
      code: "NO_API_KEY",
      message: `Falta configurar tu API Key para ${safeProvider} en Configuraci\xF3n \u2192 Hermes IA.`
    });
  }
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();
  const { history, userMessage } = buildHermesChatMessages(req.body);
  if (safeProvider === "anthropic") {
    try {
      const anthropicMessages = [
        ...history.map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: userMessage }
      ];
      const upstream = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": effectiveKey,
          "anthropic-version": "2023-06-01"
        },
        body: JSON.stringify({
          model: targetModel,
          max_tokens: 2048,
          system: effectiveSystemInstruction,
          messages: anthropicMessages,
          stream: true
        })
      });
      if (!upstream.ok || !upstream.body) {
        const errData = await upstream.json().catch(() => ({}));
        res.write(
          `data: ${JSON.stringify({
            error: true,
            code: "UPSTREAM_ERROR",
            message: errData?.error?.message || `Anthropic HTTP ${upstream.status}`
          })}

`
        );
        res.end();
        return;
      }
      const reader = upstream.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const rawJson = trimmed.slice(5).trim();
          if (!rawJson || rawJson === "[DONE]") continue;
          try {
            const evt = JSON.parse(rawJson);
            if (evt?.type === "content_block_delta" && evt?.delta?.text) {
              res.write(`data: ${JSON.stringify({ chunk: evt.delta.text })}

`);
            }
          } catch {
          }
        }
      }
      if (!res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({ done: true, modelUsed: targetModel, provider: "anthropic" })}

`
        );
        res.end();
      }
      return;
    } catch (err) {
      if (!res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({
            error: true,
            code: "NETWORK_ERROR",
            message: err?.message || "Error al conectar con Anthropic."
          })}

`
        );
        res.end();
      }
      return;
    }
  }
  const resolvedBase = sanitizeHermesBaseUrl(baseUrl, safeProvider);
  try {
    const headers = {
      "Content-Type": "application/json"
    };
    if (effectiveKey) {
      headers["Authorization"] = `Bearer ${effectiveKey}`;
    }
    if (safeProvider === "openrouter") {
      headers["HTTP-Referer"] = "https://wxdiv.studio";
      headers["X-Title"] = "WXDIV 3.0 Hermes";
    }
    const upstream = await fetch(`${resolvedBase}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: targetModel,
        stream: true,
        temperature: 0.3,
        messages: [
          { role: "system", content: effectiveSystemInstruction },
          ...history,
          { role: "user", content: userMessage }
        ]
      })
    });
    if (!upstream.ok || !upstream.body) {
      const errData = await upstream.json().catch(() => ({}));
      res.write(
        `data: ${JSON.stringify({
          error: true,
          code: "UPSTREAM_ERROR",
          message: errData?.error?.message || `${safeProvider} respondi\xF3 con HTTP ${upstream.status}`
        })}

`
      );
      res.end();
      return;
    }
    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const rawJson = trimmed.slice(5).trim();
        if (!rawJson || rawJson === "[DONE]") continue;
        try {
          const evt = JSON.parse(rawJson);
          const delta = evt?.choices?.[0]?.delta?.content;
          if (typeof delta === "string" && delta.length > 0) {
            res.write(`data: ${JSON.stringify({ chunk: delta })}

`);
          }
        } catch {
        }
      }
    }
    if (!res.writableEnded) {
      res.write(
        `data: ${JSON.stringify({ done: true, modelUsed: targetModel, provider: safeProvider })}

`
      );
      res.end();
    }
  } catch (err) {
    if (!res.writableEnded) {
      res.write(
        `data: ${JSON.stringify({
          error: true,
          code: "NETWORK_ERROR",
          message: err?.message || `Error al conectar con ${resolvedBase}.`
        })}

`
      );
      res.end();
    }
  }
});
app.get("/api/hermes/workspace/tree", async (req, res) => {
  try {
    const subDir = typeof req.query.dir === "string" ? req.query.dir : "";
    const [entries, projects] = await Promise.all([
      listWorkspaceTree(subDir),
      listWorkspaceProjects()
    ]);
    res.json({ success: true, root: "hermes-workspace", entries, projects });
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "No se pudo listar el workspace." });
  }
});
app.get("/api/hermes/workspace/file", async (req, res) => {
  try {
    const relPath = typeof req.query.path === "string" ? req.query.path : "";
    const file = await readWorkspaceFile(relPath);
    res.json({ success: true, ...file });
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "No se pudo leer el archivo." });
  }
});
app.post("/api/hermes/workspace/write", async (req, res) => {
  try {
    const relPath = typeof req.body?.path === "string" ? req.body.path : "";
    const content = typeof req.body?.content === "string" ? req.body.content : "";
    const encoding = req.body?.encoding === "base64" ? "base64" : "utf8";
    const result = await writeWorkspaceFile(relPath, content, encoding);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "No se pudo escribir el archivo." });
  }
});
app.delete("/api/hermes/workspace/file", async (req, res) => {
  try {
    const relPath = typeof req.query.path === "string" && req.query.path || typeof req.body?.path === "string" && req.body.path || "";
    const result = await deleteWorkspaceEntry(relPath);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "No se pudo eliminar la entrada." });
  }
});
app.get("/api/hermes/workspace/zip", async (req, res) => {
  try {
    const project = typeof req.query.project === "string" ? req.query.project : "";
    const zipBuf = await buildWorkspaceProjectZip(project);
    const safeName = (project || "hermes_workspace").replace(/[^a-zA-Z0-9_-]+/g, "_");
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}.zip"`);
    res.send(zipBuf);
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "No se pudo generar el ZIP." });
  }
});
app.post("/api/hermes/media/map", async (req, res) => {
  try {
    const {
      prompt = "textura retro",
      name,
      width,
      height,
      style,
      targetDir,
      projectSlug,
      engineMode,
      provider,
      apiKey,
      model,
      baseUrl,
      aiPlan
    } = req.body || {};
    const validStyle = style === "sprite" || style === "tilemap" || style === "heightmap" || style === "backdrop" ? style : void 0;
    const headerKey = req.headers["x-api-key"] || "";
    const effectiveKey = typeof apiKey === "string" && apiKey.trim() || headerKey.trim();
    const planned = await planMultimediaWithLlm({
      kind: "map",
      prompt: String(prompt),
      engineMode: typeof engineMode === "string" ? engineMode : "auto",
      provider: typeof provider === "string" ? provider : "local",
      apiKey: effectiveKey,
      model: typeof model === "string" ? model : void 0,
      baseUrl: typeof baseUrl === "string" ? baseUrl : void 0,
      clientAiPlan: aiPlan
    });
    const asset = await createMapAssetOnDisk({
      prompt: String(prompt),
      name: typeof name === "string" ? name : void 0,
      width: typeof width === "number" ? width : void 0,
      height: typeof height === "number" ? height : void 0,
      style: validStyle,
      targetDir: typeof targetDir === "string" ? targetDir : void 0,
      projectSlug: typeof projectSlug === "string" ? projectSlug : void 0,
      aiPlan: planned.plan,
      engineUsed: planned.engineUsed
    });
    res.json({ success: true, asset });
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "Error sintetizando imagen .MAP." });
  }
});
app.post("/api/hermes/media/music", async (req, res) => {
  try {
    const {
      prompt = "musica arcade",
      name,
      durationSec,
      bpm,
      targetDir,
      projectSlug,
      engineMode,
      provider,
      apiKey,
      model,
      baseUrl,
      aiPlan
    } = req.body || {};
    const headerKey = req.headers["x-api-key"] || "";
    const effectiveKey = typeof apiKey === "string" && apiKey.trim() || headerKey.trim();
    const planned = await planMultimediaWithLlm({
      kind: "music",
      prompt: String(prompt),
      engineMode: typeof engineMode === "string" ? engineMode : "auto",
      provider: typeof provider === "string" ? provider : "local",
      apiKey: effectiveKey,
      model: typeof model === "string" ? model : void 0,
      baseUrl: typeof baseUrl === "string" ? baseUrl : void 0,
      clientAiPlan: aiPlan
    });
    const asset = await createMusicAssetOnDisk({
      prompt: String(prompt),
      name: typeof name === "string" ? name : void 0,
      durationSec: typeof durationSec === "number" ? durationSec : void 0,
      bpm: typeof bpm === "number" ? bpm : void 0,
      targetDir: typeof targetDir === "string" ? targetDir : void 0,
      projectSlug: typeof projectSlug === "string" ? projectSlug : void 0,
      aiPlan: planned.plan,
      engineUsed: planned.engineUsed
    });
    res.json({ success: true, asset });
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "Error sintetizando pista .WAV." });
  }
});
app.post("/api/hermes/media/video-spec", async (req, res) => {
  try {
    const {
      prompt = "intro retro espacial",
      name,
      durationSec,
      width,
      height,
      targetDir,
      projectSlug,
      engineMode,
      provider,
      apiKey,
      model,
      baseUrl,
      aiPlan
    } = req.body || {};
    const headerKey = req.headers["x-api-key"] || "";
    const effectiveKey = typeof apiKey === "string" && apiKey.trim() || headerKey.trim();
    const planned = await planMultimediaWithLlm({
      kind: "video",
      prompt: String(prompt),
      engineMode: typeof engineMode === "string" ? engineMode : "auto",
      provider: typeof provider === "string" ? provider : "local",
      apiKey: effectiveKey,
      model: typeof model === "string" ? model : void 0,
      baseUrl: typeof baseUrl === "string" ? baseUrl : void 0,
      clientAiPlan: aiPlan
    });
    const asset = await createVideoSpecOnDisk({
      prompt: String(prompt),
      name: typeof name === "string" ? name : void 0,
      durationSec: typeof durationSec === "number" ? durationSec : void 0,
      width: typeof width === "number" ? width : void 0,
      height: typeof height === "number" ? height : void 0,
      targetDir: typeof targetDir === "string" ? targetDir : void 0,
      projectSlug: typeof projectSlug === "string" ? projectSlug : void 0,
      aiPlan: planned.plan,
      engineUsed: planned.engineUsed
    });
    res.json({ success: true, asset });
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "Error sintetizando video procedural." });
  }
});
app.post("/api/hermes/media/video-save", async (req, res) => {
  try {
    const {
      projectSlug,
      slug,
      base64,
      prompt,
      name,
      engineUsed,
      durationSec,
      width,
      height,
      bpm
    } = req.body || {};
    if (typeof base64 !== "string" || !base64.trim()) {
      return res.status(400).json({ success: false, message: "Se requiere el contenido base64 del video WebM." });
    }
    if (typeof slug !== "string" || !slug.trim()) {
      return res.status(400).json({ success: false, message: "Se requiere el slug del video." });
    }
    const saved = await saveVideoWebmIntoProject({
      projectSlug: typeof projectSlug === "string" ? projectSlug : void 0,
      slug,
      base64,
      prompt: typeof prompt === "string" ? prompt : void 0,
      name: typeof name === "string" ? name : void 0,
      engineUsed: typeof engineUsed === "string" ? engineUsed : void 0,
      durationSec: typeof durationSec === "number" ? durationSec : void 0,
      width: typeof width === "number" ? width : void 0,
      height: typeof height === "number" ? height : void 0,
      bpm: typeof bpm === "number" ? bpm : void 0
    });
    res.json({ success: true, ...saved });
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "No se pudo guardar el clip WebM." });
  }
});
app.post("/api/hermes/agent-run", async (req, res) => {
  const {
    prompt = "",
    provider = "local",
    apiKey = "",
    model = "",
    baseUrl = "",
    history = [],
    code = "",
    activeTab = "",
    projectHint = "",
    projectSlug = ""
  } = req.body || {};
  if (!String(prompt).trim()) {
    return res.status(400).json({ error: true, message: "Escribe una instrucci\xF3n para Hermes Agente." });
  }
  const allowedProviders = [
    "gemini",
    "deepseek",
    "openai",
    "anthropic",
    "groq",
    "openrouter",
    "custom",
    "local"
  ];
  const safeProvider = allowedProviders.includes(provider) ? provider : "local";
  const headerKey = req.headers["x-api-key"] || "";
  const effectiveKey = typeof apiKey === "string" && apiKey.trim() || headerKey.trim();
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();
  const sendEvent = (payload) => {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify(payload)}

`);
    }
  };
  const controller = new AbortController();
  req.on("close", () => {
    if (!res.writableEnded) controller.abort();
  });
  try {
    const result = await runHermesAgentLoop({
      prompt: String(prompt),
      provider: safeProvider,
      apiKey: effectiveKey,
      model: typeof model === "string" ? model : void 0,
      baseUrl: typeof baseUrl === "string" ? baseUrl : void 0,
      history: Array.isArray(history) ? history : [],
      currentDivCode: typeof code === "string" ? code : "",
      activeTab: typeof activeTab === "string" ? activeTab : "",
      projectHint: typeof projectHint === "string" ? projectHint : void 0,
      projectSlug: typeof projectSlug === "string" ? projectSlug : void 0,
      signal: controller.signal,
      callbacks: {
        onToolStart: (action) => sendEvent({ type: "tool_start", action }),
        onToolResult: (action) => sendEvent({ type: "tool_result", action }),
        onMediaAsset: (asset) => sendEvent({ type: "media_asset", asset }),
        onProjectReady: (project) => sendEvent({ type: "project_ready", project }),
        onChunk: (chunk) => sendEvent({ type: "chunk", chunk })
      }
    });
    sendEvent({
      type: "done",
      done: true,
      modelUsed: result.modelUsed,
      providerUsed: result.providerUsed,
      toolActions: result.toolActions,
      generatedMedia: result.generatedMedia,
      workspaceProject: result.workspaceProject,
      text: result.text
    });
    if (!res.writableEnded) res.end();
  } catch (err) {
    sendEvent({
      type: "error",
      error: true,
      message: err?.message || "El agente de disco no pudo completar la tarea."
    });
    if (!res.writableEnded) res.end();
  }
});
app.use(["/hermes-apps", "/hermes-workspace"], async (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  try {
    await ensureWorkspaceRoot();
    const rel = decodeURIComponent(req.path || "/").replace(/^\/+/, "");
    const absTarget = resolveSafeWorkspacePath(rel, true);
    if (!import_node_fs3.default.existsSync(absTarget)) {
      return res.status(404).type("text/plain; charset=utf-8").send("Archivo no encontrado en hermes-workspace");
    }
    const stat = import_node_fs3.default.statSync(absTarget);
    if (stat.isDirectory()) {
      const cleanReqUrl = req.originalUrl.split("?")[0];
      if (!cleanReqUrl.endsWith("/")) {
        return res.redirect(302, `${cleanReqUrl}/`);
      }
      const indexHtml = import_path.default.join(absTarget, "index.html");
      if (import_node_fs3.default.existsSync(indexHtml) && import_node_fs3.default.statSync(indexHtml).isFile()) {
        res.setHeader("Cache-Control", "no-cache");
        return res.sendFile(indexHtml);
      }
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.send(renderStaticDirectoryIndex(absTarget, cleanReqUrl));
    }
    if (stat.isFile()) {
      if (/\.(html?|htm)$/i.test(absTarget)) {
        res.setHeader("Cache-Control", "no-cache");
      }
      return res.sendFile(absTarget);
    }
    return next();
  } catch {
    return res.status(403).type("text/plain; charset=utf-8").send("Ruta no permitida");
  }
});
app.post("/api/gemini/generate-sprite", async (req, res) => {
  const { prompt = "", size = 16, name = "sprite", apiKey = "" } = req.body || {};
  const headerKey = req.headers["x-api-key"];
  const effectiveKey = apiKey && apiKey.trim() || headerKey;
  const ai = resolveAI(effectiveKey);
  if (!ai) {
    return res.json(generateProceduralSpriteFallback(prompt, size, name));
  }
  const systemInstruction = `You are a retro pixel-art generator for DIV Games Studio (WXDIV 3.0).
Generate a pixel art grid of size ${size}x${size} based on the user's prompt.
Return ONLY a valid JSON object matching this schema:
{
  "name": "string",
  "width": ${size},
  "height": ${size},
  "palette": ["#00000000", "#112233", ...], // Array of hex color strings. First entry MUST be "#00000000" for transparent.
  "pixels": [[0, 1, 2, ...], ...] // 2D array of palette indices for each (y, x), where 0 is transparent.
}
Do not include markdown ticks or any extra text, only the raw JSON.`;
  try {
    const result = await generateGeminiWithFallback(ai, {
      contents: `Create pixel art for: ${prompt} (size: ${size}x${size}, name: ${name})`,
      models: ["gemini-4-hydrogen", "gemini-3.1-flash-lite"],
      config: {
        systemInstruction,
        responseMimeType: "application/json"
      }
    });
    const parsed = JSON.parse(result.text || "{}");
    if (!parsed.pixels || !parsed.palette) {
      throw new Error("Invalid sprite JSON structure");
    }
    res.json(parsed);
  } catch (error) {
    console.warn("Gemini sprite API error, providing procedural sprite fallback:", error?.message || error);
    res.json(generateProceduralSpriteFallback(prompt, size, name));
  }
});
app.get("/api/cloud-build/capabilities", async (_req, res) => {
  try {
    const caps = await getCloudCompilerCapabilities();
    res.json({ success: true, capabilities: caps });
  } catch (err) {
    res.status(500).json({ success: false, message: err?.message || "Error consultando capacidades" });
  }
});
app.post("/api/android/keystore/generate", (req, res) => {
  try {
    const result = generateReleaseKeystore(req.body || {});
    res.json({ success: true, keystore: result });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err?.message || "No se pudo generar el keystore PKCS#12"
    });
  }
});
app.post("/api/android/keystore/inspect", (req, res) => {
  try {
    const { keystoreP12Base64, password } = req.body || {};
    if (!keystoreP12Base64) {
      return res.status(400).json({ success: false, message: "Falta el archivo .p12/.pfx codificado." });
    }
    const info = inspectKeystoreP12(keystoreP12Base64, password || "");
    res.json({ success: true, info });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err?.message || "Contrase\xF1a incorrecta o archivo PKCS#12 inv\xE1lido."
    });
  }
});
app.post("/api/android/sign-package", async (req, res) => {
  try {
    const { entries, keystoreP12Base64, password, alias } = req.body || {};
    if (!Array.isArray(entries) || entries.length === 0 || !keystoreP12Base64) {
      return res.status(400).json({
        success: false,
        message: "Se requieren archivos del proyecto y un keystore .p12 v\xE1lido para firmar."
      });
    }
    const signed = await signPackageManifestArchive({
      entries,
      keystoreP12Base64,
      password: password || "",
      alias
    });
    res.json({ success: true, ...signed });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err?.message || "Error firmando el paquete con PKCS#7."
    });
  }
});
app.post("/api/cloud-build/express", async (req, res) => {
  try {
    const result = await compileExpressCloudApp(req.body || {});
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err?.message || "No se pudo compilar tu idea en la nube."
    });
  }
});
app.get("/api/cloud-build/express/:buildId", (req, res) => {
  const meta = readExpressBuildMeta(req.params.buildId);
  if (!meta) {
    return res.status(404).json({ success: false, message: "Publicaci\xF3n no encontrada." });
  }
  res.json({ success: true, meta });
});
app.get("/p/:buildId", (req, res, next) => {
  if (req.originalUrl.endsWith("/")) return next();
  const dir = getExpressBuildDir(req.params.buildId);
  if (!dir) {
    return res.status(404).send("<h1>Publicaci\xF3n no encontrada</h1>");
  }
  res.redirect(302, `/p/${req.params.buildId}/`);
});
app.get("/p/:buildId/", (req, res) => {
  const dir = getExpressBuildDir(req.params.buildId);
  if (!dir) {
    return res.status(404).send("<h1>Esta app no existe o expir\xF3.</h1>");
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.sendFile(import_path.default.join(dir, "index.html"));
});
app.get("/p/:buildId/manifest.webmanifest", (req, res) => {
  const dir = getExpressBuildDir(req.params.buildId);
  if (!dir) return res.status(404).end();
  res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
  res.sendFile(import_path.default.join(dir, "manifest.webmanifest"));
});
app.get("/p/:buildId/sw.js", (req, res) => {
  const dir = getExpressBuildDir(req.params.buildId);
  if (!dir) return res.status(404).end();
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Service-Worker-Allowed", `/p/${req.params.buildId}/`);
  res.sendFile(import_path.default.join(dir, "sw.js"));
});
app.get("/p/:buildId/icon-192.png", (req, res) => {
  const dir = getExpressBuildDir(req.params.buildId);
  if (!dir) return res.status(404).end();
  res.setHeader("Content-Type", "image/png");
  res.sendFile(import_path.default.join(dir, "icon-192.png"));
});
app.get("/p/:buildId/icon-512.png", (req, res) => {
  const dir = getExpressBuildDir(req.params.buildId);
  if (!dir) return res.status(404).end();
  res.setHeader("Content-Type", "image/png");
  res.sendFile(import_path.default.join(dir, "icon-512.png"));
});
app.get("/p/:buildId/icon-maskable-512.png", (req, res) => {
  const dir = getExpressBuildDir(req.params.buildId);
  if (!dir) return res.status(404).end();
  const maskPath = import_path.default.join(dir, "icon-maskable-512.png");
  res.setHeader("Content-Type", "image/png");
  res.sendFile(import_node_fs3.default.existsSync(maskPath) ? maskPath : import_path.default.join(dir, "icon-512.png"));
});
app.get("/p/:buildId/pwa-bundle.zip", async (req, res) => {
  try {
    const zipBuf = await buildExpressPwaZipBuffer(req.params.buildId);
    if (!zipBuf) return res.status(404).send("No encontrado");
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${req.params.buildId}-pwa.zip"`);
    res.send(zipBuf);
  } catch (err) {
    res.status(500).send(err?.message || "Error empaquetando PWA");
  }
});
app.get("/p/:buildId/download-html", (req, res) => {
  const dir = getExpressBuildDir(req.params.buildId);
  if (!dir) return res.status(404).send("No encontrado");
  const filePath = import_path.default.join(dir, "offline.html");
  if (!import_node_fs3.default.existsSync(filePath)) return res.status(404).send("No encontrado");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${req.params.buildId}.html"`);
  res.sendFile(filePath);
});
app.get("/p/:buildId/app.apk", (req, res) => {
  const dir = getExpressBuildDir(req.params.buildId);
  if (!dir) return res.status(404).send("No encontrado");
  const apkPath = import_path.default.join(dir, "app.apk");
  if (!import_node_fs3.default.existsSync(apkPath)) {
    return res.status(404).send("APK no disponible en este servidor.");
  }
  res.setHeader("Content-Type", "application/vnd.android.package-archive");
  res.setHeader("Content-Disposition", `attachment; filename="${req.params.buildId}.apk"`);
  res.sendFile(apkPath);
});
function escapeHtmlText(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
var BLOCKED_ROOT_ENTRIES = /* @__PURE__ */ new Set([
  "src",
  "node_modules",
  "scripts",
  "dist",
  "dev-dist",
  "public",
  "server.ts",
  "package.json",
  "package-lock.json",
  "bun.lock",
  "tsconfig.json",
  "vite.config.ts",
  "metadata.json",
  "index.html",
  "index.htm"
]);
function safeResolveStaticPath(baseDir, reqPath, enforceRootBlocklist = false) {
  let decoded = reqPath;
  try {
    decoded = decodeURIComponent(reqPath);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const normalized = decoded.replace(/\\/g, "/").replace(/^\/+/, "");
  const segments = normalized.split("/").filter(Boolean);
  if (segments.some((seg) => seg.startsWith(".") || seg === "..")) {
    return null;
  }
  if (enforceRootBlocklist && (segments.length === 0 || BLOCKED_ROOT_ENTRIES.has(segments[0]))) {
    return null;
  }
  const resolved = import_path.default.resolve(baseDir, normalized);
  const rootWithSep = baseDir.endsWith(import_path.default.sep) ? baseDir : baseDir + import_path.default.sep;
  if (resolved !== baseDir && !resolved.startsWith(rootWithSep)) {
    return null;
  }
  return resolved;
}
function renderStaticDirectoryIndex(dirPath, urlPath) {
  const cleanUrlPath = urlPath.endsWith("/") ? urlPath : `${urlPath}/`;
  const entries = import_node_fs3.default.readdirSync(dirPath, { withFileTypes: true }).filter((entry) => !entry.name.startsWith(".")).sort((a, b) => {
    if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  const itemsHtml = entries.map((entry) => {
    const suffix = entry.isDirectory() ? "/" : "";
    const href = encodeURI(`${cleanUrlPath}${entry.name}${suffix}`);
    const label = escapeHtmlText(`${entry.name}${suffix}`);
    const badge = entry.isDirectory() ? "Carpeta" : import_path.default.extname(entry.name).toLowerCase() || "Archivo";
    return `<li style="margin:6px 0;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 12px;border:1px solid #e2e8f0;border-radius:8px;background:#fff;">
        <a href="${href}" style="color:#7c2d48;font-weight:600;text-decoration:none;word-break:break-all;">${label}</a>
        <span style="font-size:12px;color:#64748b;font-family:monospace;">${escapeHtmlText(badge)}</span>
      </li>`;
  }).join("\n");
  const parentHref = cleanUrlPath !== "/" ? encodeURI(cleanUrlPath.replace(/[^/]+\/$/, "") || "/") : null;
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>\xCDndice de ${escapeHtmlText(cleanUrlPath)}</title>
  </head>
  <body style="margin:0;padding:24px;font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;">
    <main style="max-width:720px;margin:0 auto;">
      <h1 style="font-size:18px;margin:0 0 6px;">Contenido de ${escapeHtmlText(cleanUrlPath)}</h1>
      <p style="font-size:13px;color:#475569;margin:0 0 16px;">M\xF3dulos y subcarpetas disponibles en el servidor.</p>
      ${parentHref ? `<div style="margin-bottom:12px;"><a href="${parentHref}" style="font-size:13px;color:#334155;text-decoration:none;font-weight:600;">\u2190 Subir nivel</a></div>` : ""}
      <ul style="list-style:none;padding:0;margin:0;">
        ${itemsHtml || `<li style="padding:12px;color:#64748b;font-size:13px;">Carpeta vac\xEDa</li>`}
      </ul>
    </main>
  </body>
</html>`;
}
function createInternalFolderAndHtmlMiddleware(staticRoots, options) {
  return (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const reqPath = req.path || "/";
    if (reqPath.startsWith("/api/") || reqPath.startsWith("/p/") || reqPath.startsWith("/hermes-apps") || reqPath.startsWith("/hermes-workspace") || reqPath.startsWith("/@") || reqPath.startsWith("/src/") || reqPath.startsWith("/node_modules/")) {
      return next();
    }
    if (!options?.allowRoot && (reqPath === "/" || reqPath === "/index.html")) {
      return next();
    }
    for (const rootSpec of staticRoots) {
      const rootDir = rootSpec.dir;
      if (!import_node_fs3.default.existsSync(rootDir)) continue;
      const resolved = safeResolveStaticPath(rootDir, reqPath, Boolean(rootSpec.enforceBlocklist));
      if (resolved && import_node_fs3.default.existsSync(resolved)) {
        const stat = import_node_fs3.default.statSync(resolved);
        if (stat.isDirectory()) {
          if (!reqPath.endsWith("/")) {
            const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
            return res.redirect(302, `${reqPath}/${qs}`);
          }
          const idxHtml = import_path.default.join(resolved, "index.html");
          const idxHtm = import_path.default.join(resolved, "index.htm");
          if (import_node_fs3.default.existsSync(idxHtml) && import_node_fs3.default.statSync(idxHtml).isFile()) {
            res.setHeader("Cache-Control", "no-cache");
            return res.sendFile(idxHtml);
          }
          if (import_node_fs3.default.existsSync(idxHtm) && import_node_fs3.default.statSync(idxHtm).isFile()) {
            res.setHeader("Cache-Control", "no-cache");
            return res.sendFile(idxHtm);
          }
          if (reqPath !== "/") {
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.setHeader("Cache-Control", "no-cache");
            return res.send(renderStaticDirectoryIndex(resolved, reqPath));
          }
        } else if (stat.isFile()) {
          if (/\.(html?|htm)$/i.test(resolved)) {
            res.setHeader("Cache-Control", "no-cache");
          }
          return res.sendFile(resolved);
        }
      }
      if (!import_path.default.extname(reqPath) && !reqPath.endsWith("/")) {
        for (const ext of [".html", ".htm"]) {
          const resolvedHtml = safeResolveStaticPath(
            rootDir,
            `${reqPath}${ext}`,
            Boolean(rootSpec.enforceBlocklist)
          );
          if (resolvedHtml && import_node_fs3.default.existsSync(resolvedHtml) && import_node_fs3.default.statSync(resolvedHtml).isFile()) {
            res.setHeader("Cache-Control", "no-cache");
            return res.sendFile(resolvedHtml);
          }
        }
      }
    }
    return next();
  };
}
async function startServer() {
  const httpServer = import_http.default.createServer(app);
  const publicPath = import_path.default.resolve(process.cwd(), "public");
  if (process.env.NODE_ENV !== "production") {
    if (process.env.DISABLE_HMR === "true") {
      app.get("/@vite/client", (_req, res) => {
        res.type("application/javascript");
        res.setHeader("Cache-Control", "no-store");
        res.send(`
const sheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }
    app.use(
      createInternalFolderAndHtmlMiddleware(
        [{ dir: publicPath }, { dir: process.cwd(), enforceBlocklist: true }],
        { allowRoot: false }
      )
    );
    const vite = await (0, import_vite.createServer)({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === "true" ? false : { server: httpServer }
      },
      appType: "mpa"
    });
    app.use(vite.middlewares);
  } else {
    const currentDir = typeof __dirname !== "undefined" ? __dirname : process.cwd();
    const distPath = import_node_fs3.default.existsSync(import_path.default.join(process.cwd(), "dist", "index.html")) ? import_path.default.join(process.cwd(), "dist") : import_node_fs3.default.existsSync(import_path.default.join(currentDir, "index.html")) ? currentDir : import_path.default.join(process.cwd(), "dist");
    const staticRootSpecs = [
      { dir: distPath },
      ...import_node_fs3.default.existsSync(publicPath) && publicPath !== distPath ? [{ dir: publicPath }] : [],
      { dir: process.cwd(), enforceBlocklist: true }
    ];
    app.use(createInternalFolderAndHtmlMiddleware(staticRootSpecs, { allowRoot: true }));
    for (const rootDir of Array.from(/* @__PURE__ */ new Set([distPath, ...import_node_fs3.default.existsSync(publicPath) ? [publicPath] : []]))) {
      app.use(
        import_express.default.static(rootDir, {
          extensions: ["html", "htm"],
          index: ["index.html", "index.htm"]
        })
      );
    }
    app.get("*", (req, res) => {
      if (req.path.startsWith("/api/")) {
        return res.status(404).json({ error: "Endpoint no encontrado" });
      }
      if (req.path === "/" || req.path === "/index.html") {
        return res.sendFile(import_path.default.join(distPath, "index.html"));
      }
      return res.status(404).type("text/html; charset=utf-8").send(
        `<!doctype html><html lang="es"><head><meta charset="utf-8" /><title>404 - No encontrado</title></head><body style="font-family:system-ui,sans-serif;padding:32px;color:#0f172a;background:#f8fafc;"><h1>404 \u2014 Ruta o subcarpeta no encontrada</h1><p>La ruta <code>${escapeHtmlText(req.path)}</code> no existe en el servidor.</p><p><a href="/" style="color:#7c2d48;font-weight:600;">Volver a WXDIV Studio</a></p></body></html>`
      );
    });
  }
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`WXDIV 3.0 Server running on http://localhost:${PORT}`);
  });
}
startServer();
//# sourceMappingURL=server.cjs.map
