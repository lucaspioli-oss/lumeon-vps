import { FamilyAdminPanel } from "@/components/family/family-admin-panel"

interface Props {
  params: Promise<{ secret: string }>
}

export default async function FamilyAdminPage({ params }: Props) {
  const { secret } = await params

  return (
    <div className="min-h-screen bg-gradient-to-br from-surface-base via-surface-card to-surface-base flex items-center justify-center px-4 py-10">
      <FamilyAdminPanel secret={secret} />
    </div>
  )
}
