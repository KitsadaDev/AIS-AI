/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  ...(process.env.STATIC_EXPORT === '1' ? { output: 'export', trailingSlash: true } : {}),
};

export default nextConfig;
