import type { NextConfig } from "next";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : undefined;
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");

const nextConfig: NextConfig = {
  /* config options here */
  async rewrites() {
    return supabaseUrl ? {
      afterFiles: [{
        source: "/images/:path*",
        destination: `${supabaseUrl}/storage/v1/object/public/site-images/:path*`,
      }],
    } : [];
  },
  images: {
    qualities: [75, 85, 90],
    remotePatterns: supabaseHost ? ["promotion-images", "doctor-images", "treatment-images", "homepage-images", "site-images"].map((bucket) => ({
      protocol: "https" as const,
      hostname: supabaseHost,
      pathname: `/storage/v1/object/public/${bucket}/**`,
    })) : [],
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      // Only Tailwind's entry file needs this loader. Applying `as: "*.css"`
      // to CSS Modules makes them global and removes their class-name exports.
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
