"use client"

import { useParams } from "next/navigation"
import { ProfessionalProfile } from "@/components/portal/professional-profile"

export default function ProfessionalPage() {
  const params = useParams<{ id: string }>()
  const profileId = Number(params?.id)
  return <ProfessionalProfile profileId={profileId} />
}
