import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /*
    One address for the site. www is sent to the bare domain permanently, so a
    search engine sees one site rather than two copies splitting its ranking.
    Done here rather than in a proxy, because a config redirect is answered by
    the platform's router without running a function per request.
  */
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.stelhacks.xyz" }],
        destination: "https://stelhacks.xyz/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
