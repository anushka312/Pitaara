import { SplashIntro } from "@/components/SplashIntro";
import { getAuthenticatedContext, getPostAuthRedirectPath } from "@/lib/auth/server";

export default async function SplashPage({
  searchParams,
}: {
  searchParams: Promise<{ replay?: string }>;
}) {
  const params = await searchParams;
  const forceReplay = params.replay === "1";

  const { user } = await getAuthenticatedContext();
  const nextHref = user ? await getPostAuthRedirectPath(user.id) : "/login";

  return (
    <SplashIntro
      nextHref={nextHref}
      forceReplay={forceReplay}
      isLoggedIn={Boolean(user)}
    />
  );
}
