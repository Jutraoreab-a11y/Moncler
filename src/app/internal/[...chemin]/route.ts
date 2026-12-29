import { interne } from "@/lib/fadmin";

export const dynamic = "force-dynamic";
const traiter = (req: Request) => interne(req, { app: "felor" });
export { traiter as GET, traiter as POST, traiter as DELETE };
