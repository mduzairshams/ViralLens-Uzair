import Link from "next/link";
import { InsighterWordmark } from "@/components/brand/insighter-logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <InsighterWordmark variant="dark" size="lg" />
      <h1 className="mt-8 font-serif text-3xl text-foreground">
        Page not found
      </h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        The page you are looking for does not exist or has been moved.
      </p>
      <div className="mt-6">
        <Link href="/">
          <Button>Return to Insighter</Button>
        </Link>
      </div>
    </div>
  );
}
