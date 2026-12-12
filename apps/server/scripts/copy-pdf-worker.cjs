
const fs = require("node:fs");
const path = require("node:path");

const source = path.resolve(
    __dirname,
    "../../../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"
);

const destinationDirectory = path.resolve(__dirname, "../dist");
const destination = path.join(destinationDirectory, "pdf.worker.mjs");

fs.mkdirSync(destinationDirectory, { recursive: true });
fs.copyFileSync(source, destination);

console.log("[Insighter] PDF.js worker copied to:", destination);
