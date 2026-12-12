import { EmptyState } from "@/components/ui/States";
import { LinkButton } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <div className="container-page py-20">
      <EmptyState title="We couldn't find that page" description="The link may be broken, or the movie or cinema may no longer be listed." action={<div className="flex flex-wrap justify-center gap-2"><LinkButton href="/">Go home</LinkButton><LinkButton href="/discover" variant="secondary">Discover movies</LinkButton></div>} />
    </div>
  );
}
