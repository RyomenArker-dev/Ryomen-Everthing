"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/States";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="container-page py-20">
      <ErrorState description={<>Please try again. If it keeps happening, let us know{error.digest ? ` (reference ${error.digest})` : ""}.</>} action={<Button onClick={reset}>Try again</Button>} />
    </div>
  );
}
