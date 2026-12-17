import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Kunci root ke folder proyek ini (ada package-lock.json lain di /home/butheng).
  outputFileTracingRoot: projectRoot,
};

export default nextConfig;
