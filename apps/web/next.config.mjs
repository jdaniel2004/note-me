/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // @noteme/shared is a TS/CJS workspace package — let Next transpile it.
  transpilePackages: ['@noteme/shared'],
};

export default nextConfig;
