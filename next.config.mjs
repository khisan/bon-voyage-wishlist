import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Kunci root ke folder proyek ini (ada package-lock.json lain di /home/butheng).
  outputFileTracingRoot: projectRoot,
  experimental: {
    // Upload foto (maks 8 MB di kode) lewat Server Action tidak boleh mentok
    // batas bawaan 1 MB.
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
