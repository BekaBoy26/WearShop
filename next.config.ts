import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Фото товаров из Vercel Blob (пути products/<id>/<имя>.jpg) идут через оптимизацию next/image.
    remotePatterns: [
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com", port: "", pathname: "/products/**", search: "" },
    ],
  },
};

export default nextConfig;
