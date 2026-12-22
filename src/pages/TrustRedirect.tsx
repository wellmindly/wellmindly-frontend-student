import { useEffect } from "react";

/**
 * /trust is the Trust Centre, a static page shipped as public/trust.html.
 * Until the CloudFront edge function serves /trust straight from trust.html,
 * the SPA gets the request: hand over to the static file with a full load.
 */
export function TrustRedirect() {
  useEffect(() => {
    window.location.replace("/trust.html");
  }, []);
  return (
    <p className="p-6 text-sm text-ink-600">
      Opening the Trust Centre… <a href="/trust.html" className="underline">Continue</a>
    </p>
  );
}
