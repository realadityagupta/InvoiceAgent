// Which commit is deployed, so anyone can check that the live site runs the latest code.
// Vercel sets these at build time; a commit id is public on the repo anyway.
export function GET() {
  return Response.json({
    commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
    branch: process.env.VERCEL_GIT_COMMIT_REF ?? null,
    environment: process.env.VERCEL_ENV ?? "local",
  });
}
