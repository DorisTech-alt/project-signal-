// Local semantic check of the Edge Functions. Deployment uses Deno's native globals.
declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (req: Request) => Response | Promise<Response>): void };
