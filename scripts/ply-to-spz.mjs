#!/usr/bin/env node
/**
 * PLY -> SPZ 変換スクリプト (@sparkjsdev/spark の transcodeSpz を使用)
 * Usage: node scripts/ply-to-spz.mjs <input.ply> <output.spz>
 */
import fs from "node:fs";
import path from "node:path";
import { transcodeSpz } from "@sparkjsdev/spark";

const [inPath, outPath] = process.argv.slice(2);
if (!inPath || !outPath) {
  console.error("Usage: node scripts/ply-to-spz.mjs <input.ply> <output.spz>");
  process.exit(1);
}

const absIn = path.resolve(inPath);
const absOut = path.resolve(outPath);
const bytes = new Uint8Array(fs.readFileSync(absIn));

const { fileBytes } = await transcodeSpz({
  inputs: [{ fileBytes: bytes, pathOrUrl: absIn }],
  maxSh: 0,
  fractionalBits: 12,
});

fs.writeFileSync(absOut, fileBytes);
const inKb = (bytes.byteLength / 1024).toFixed(1);
const outKb = (fileBytes.byteLength / 1024).toFixed(1);
console.log(`Converted: ${path.basename(absIn)} (${inKb} KB) -> ${path.basename(absOut)} (${outKb} KB)`);
