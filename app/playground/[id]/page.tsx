import { db } from "@/lib/db";
import { notFound } from "next/navigation";
import { currentUser } from "@/modules/auth/actions";

export default async function PlaygroundPage({ params }: { params: { id: string } }) {
  const user = await currentUser();
  const id = params.id;

  if (!id) return notFound();

  const playground = await db.playground.findUnique({
    where: { id },
    include: {
      user: true,
      starmark: { select: { isMarked: true } },
    },
  });

  if (!playground) return notFound();
  // Optional: restrict access to owner only
  if (playground.userId !== user?.id) return notFound();

  return (
    <div className="max-w-4xl mx-auto p-6">
      <h1 className="text-2xl font-semibold mb-2">{playground.title}</h1>
      {playground.description && (
        <p className="text-muted-foreground mb-4">{playground.description}</p>
      )}
      <div className="flex gap-4 text-sm">
        <div>
          <span className="font-medium">Template:</span> {playground.template}
        </div>
        <div>
          <span className="font-medium">Starred:</span> {playground.starmark?.[0]?.isMarked ? "Yes" : "No"}
        </div>
      </div>
    </div>
  );
}
