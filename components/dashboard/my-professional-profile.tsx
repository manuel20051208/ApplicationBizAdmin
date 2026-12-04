"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { BriefcaseBusiness, Camera, ExternalLink, Loader2, LocateFixed, Pencil, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { Map, MapControls, MapMarker, MarkerContent } from "@/components/ui/map"
import { DEFAULT_CENTER, FlyTo, MapClickHandler, Pin, round6 } from "@/components/maps/map-helpers"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatCurrency } from "@/lib/format"
import { fetchAdminProfile, refreshBusinessModules } from "@/lib/services/adminService"
import {
  PRICE_UNIT_LABEL,
  createMyService,
  deactivateMyProfessionalProfile,
  deleteMyService,
  fetchMyProfessionalProfile,
  saveMyProfessionalProfile,
  updateMyService,
  uploadMyProfessionalPhoto,
  type Offering,
  type PriceUnit,
  type ProfessionalProfile,
} from "@/lib/services/professionalService"

const MAX_SERVICES = 20
const MAX_PHOTO_BYTES = 5 * 1024 * 1024

interface FormState {
  displayName: string
  headline: string
  category: string
  bio: string
  skills: string
  yearsExperience: string
  hourlyRate: string
  address: string
  serviceRadiusKm: string
  available: boolean
  latitude: number | null
  longitude: number | null
}

const EMPTY_FORM: FormState = {
  displayName: "",
  headline: "",
  category: "",
  bio: "",
  skills: "",
  yearsExperience: "",
  hourlyRate: "",
  address: "",
  serviceRadiusKm: "10",
  available: true,
  latitude: null,
  longitude: null,
}

function formFromProfile(profile: ProfessionalProfile): FormState {
  return {
    displayName: profile.displayName ?? "",
    headline: profile.headline ?? "",
    category: profile.category ?? "",
    bio: profile.bio ?? "",
    skills: (profile.skills ?? []).join(", "),
    yearsExperience: profile.yearsExperience != null ? String(profile.yearsExperience) : "",
    hourlyRate: profile.hourlyRate != null ? String(profile.hourlyRate) : "",
    address: profile.address ?? "",
    serviceRadiusKm: profile.serviceRadiusKm != null ? String(profile.serviceRadiusKm) : "10",
    available: profile.available ?? true,
    latitude: profile.latitude ?? null,
    longitude: profile.longitude ?? null,
  }
}

const onlyDigits = (value: string) => value.replace(/[^\d]/g, "")

/**
 * Perfil de servicios del ADMIN (módulo SERVICIOS, decisión 2026-12-04: la tienda /portal es solo
 * para consumidores). Crear/editar el perfil, foto, servicios ofrecidos y desactivarlo.
 * Al crearlo se precargan nombre del negocio, teléfono y ubicación de la tienda del admin.
 */
export function MyProfessionalProfile() {
  const [profile, setProfile] = useState<ProfessionalProfile | null>(null)
  const [adminDefaults, setAdminDefaults] = useState<FormState>(EMPTY_FORM)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const data = await fetchMyProfessionalProfile()
      setProfile(data)
      setEditing(false)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "No se pudo cargar tu perfil profesional")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // Precarga desde la cuenta del admin (así no se escriben dos veces los mismos datos).
  useEffect(() => {
    fetchAdminProfile()
      .then((admin) =>
        setAdminDefaults({
          ...EMPTY_FORM,
          displayName: admin.businessName || admin.fullName || "",
          address: admin.address ?? "",
          latitude: admin.latitude ?? null,
          longitude: admin.longitude ?? null,
        })
      )
      .catch(() => {
        // Sin precarga: el formulario sigue funcionando vacío.
      })
  }, [])

  if (loading) {
    return (
      <div className="max-w-3xl space-y-4">
        <div className="h-6 w-56 animate-pulse rounded bg-muted" />
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="max-w-3xl">
        <h1 className="text-xl font-bold text-foreground">Perfil de servicios</h1>
        <p className="mt-4 text-sm text-foreground">No se pudo cargar tu perfil de servicios.</p>
        <p className="mt-1 break-words text-xs text-muted-foreground">{loadError}</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => void load()}>
          Reintentar
        </Button>
      </div>
    )
  }

  const active = Boolean(profile?.active)

  if (!profile || editing || !active) {
    return (
      <div className="max-w-3xl">
        <h1 className="text-xl font-bold text-foreground">{profile && active ? "Editar perfil de servicios" : "Perfil de servicios"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {profile && !active
            ? "Tu perfil está desactivado y no aparece en las búsquedas. Revisa tus datos y guárdalo para activarlo de nuevo."
            : profile
              ? "Los cambios se ven de inmediato en tu ficha pública."
              : "Ofrece tus servicios (plomería, clases, reparaciones…) y deja que clientes cercanos te contraten desde la tienda. Usamos los datos de tu negocio para llenarlo más rápido."}
        </p>
        {!profile && !editing ? (
          <Button className="mt-5 gap-2" onClick={() => setEditing(true)}>
            <BriefcaseBusiness className="size-4" aria-hidden /> Crear mi perfil de servicios
          </Button>
        ) : (
          <ProfileForm
            // Se vuelve a montar cuando llega la precarga del admin (solo al crear).
            key={profile ? `perfil-${profile.id}` : `nuevo-${adminDefaults.displayName}-${adminDefaults.latitude ?? ""}`}
            initial={profile ? formFromProfile(profile) : adminDefaults}
            isNew={!profile}
            onCancel={profile && active ? () => setEditing(false) : !profile ? () => setEditing(false) : undefined}
            onSaved={(saved) => {
              setProfile(saved)
              setEditing(false)
            }}
          />
        )}
      </div>
    )
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">Perfil de servicios</h1>
          <p className="mt-1 text-sm text-muted-foreground">Así te ven los clientes que buscan servicios cerca en la tienda.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link href="/dashboard-servicios">
              <ExternalLink className="size-4" aria-hidden /> Ver mi dashboard
            </Link>
          </Button>
          <Button size="sm" className="gap-1.5" onClick={() => setEditing(true)}>
            <Pencil className="size-4" aria-hidden /> Editar
          </Button>
        </div>
      </div>

      <ProfileSummary profile={profile} onPhotoChanged={setProfile} />
      <ServicesCard
        services={profile.services ?? []}
        onChange={(services) => setProfile((current) => (current ? { ...current, services } : current))}
      />
      <DeactivateCard onDeactivated={() => void load()} />
    </div>
  )
}

function ProfileSummary({
  profile,
  onPhotoChanged,
}: {
  profile: ProfessionalProfile
  onPhotoChanged: (profile: ProfessionalProfile) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith("image/")) {
      toast.error("Elige una imagen (JPG, PNG o WebP)")
      return
    }
    if (file.size > MAX_PHOTO_BYTES) {
      toast.error("La imagen es muy pesada (máximo 5 MB)")
      return
    }
    setUploading(true)
    try {
      const updated = await uploadMyProfessionalPhoto(file)
      onPhotoChanged(updated)
      toast.success("Foto actualizada")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo subir la foto")
    } finally {
      setUploading(false)
      if (inputRef.current) inputRef.current.value = ""
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-4" aria-label="Resumen del perfil">
      <div className="flex items-start gap-4">
        <div className="relative">
          <Avatar className="size-20">
            {profile.photo ? <AvatarImage src={profile.photo} alt="" referrerPolicy="no-referrer" /> : null}
            <AvatarFallback className="bg-primary/15 text-lg font-bold uppercase text-primary">
              {(profile.displayName || "PR").substring(0, 2)}
            </AvatarFallback>
          </Avatar>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            aria-label="Cambiar foto"
            className="absolute -bottom-1 -right-1 flex size-8 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm hover:bg-muted"
          >
            {uploading ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold text-foreground">{profile.displayName}</p>
          <p className="text-sm text-muted-foreground">{profile.headline}</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>{profile.category}</span>
            {profile.yearsExperience != null && <span>{profile.yearsExperience} años de experiencia</span>}
            {profile.hourlyRate != null && <span>{formatCurrency(profile.hourlyRate)} por hora</span>}
            <span>Atiende hasta {profile.serviceRadiusKm} km</span>
            <span className={profile.available ? "text-emerald-700 dark:text-emerald-400" : ""}>
              {profile.available ? "Disponible" : "No disponible"}
            </span>
          </div>
          {profile.skills?.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {profile.skills.map((skill) => (
                <span key={skill} className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-foreground">
                  {skill}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      {profile.bio && <p className="mt-4 whitespace-pre-wrap break-words text-sm text-foreground">{profile.bio}</p>}
    </section>
  )
}

function ProfileForm({
  initial,
  isNew,
  onCancel,
  onSaved,
}: {
  initial: FormState
  isNew: boolean
  onCancel?: () => void
  onSaved: (profile: ProfessionalProfile) => void
}) {
  const [form, setForm] = useState<FormState>(initial)
  const [saving, setSaving] = useState(false)
  const [locating, setLocating] = useState(false)
  const [focus, setFocus] = useState<{ latitude: number; longitude: number; zoom: number } | null>(null)

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((current) => ({ ...current, [key]: value }))

  const hasCoords = form.latitude != null && form.longitude != null

  const handleLocate = () => {
    if (!("geolocation" in navigator)) {
      toast.error("Tu navegador no permite obtener la ubicación")
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setForm((current) => ({ ...current, latitude: coords.latitude, longitude: coords.longitude }))
        setFocus({ latitude: coords.latitude, longitude: coords.longitude, zoom: 16 })
        setLocating(false)
      },
      () => {
        setLocating(false)
        toast.error("No se pudo obtener tu ubicación")
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 }
    )
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (saving) return
    if (!form.headline.trim() || !form.category.trim()) {
      toast.error("Completa el título y la categoría")
      return
    }
    // El backend exige ubicación si el negocio aún no tiene una (400); la del negocio se precarga.
    if (!hasCoords) {
      toast.error("Marca en el mapa desde dónde atiendes")
      return
    }
    const skills = form.skills
      .split(",")
      .map((skill) => skill.trim())
      .filter(Boolean)
    if (skills.length > 20) {
      toast.error("Máximo 20 habilidades")
      return
    }
    const radius = Number(form.serviceRadiusKm)
    if (!Number.isFinite(radius) || radius <= 0 || radius > 100) {
      toast.error("El radio de servicio debe estar entre 1 y 100 km")
      return
    }
    const years = form.yearsExperience ? Number(form.yearsExperience) : null
    if (years != null && (years < 0 || years > 80)) {
      toast.error("Los años de experiencia deben estar entre 0 y 80")
      return
    }

    setSaving(true)
    try {
      const saved = await saveMyProfessionalProfile({
        // Vacío = se muestra el nombre del negocio.
        displayName: form.displayName.trim() || null,
        headline: form.headline.trim(),
        category: form.category.trim(),
        bio: form.bio.trim() || null,
        skills,
        yearsExperience: years,
        hourlyRate: form.hourlyRate ? Number(form.hourlyRate) : null,
        address: form.address.trim() || null,
        latitude: round6(form.latitude as number),
        longitude: round6(form.longitude as number),
        serviceRadiusKm: radius,
        available: form.available,
      })
      toast.success(isNew ? "¡Listo! Ya apareces en la búsqueda de servicios" : "Perfil guardado")
      onSaved(saved)
      // PUT /me activa SERVICIOS solo (V29): actualizar el menú.
      void refreshBusinessModules()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar tu perfil")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="pro-name">Nombre que verán los clientes</Label>
          <Input id="pro-name" value={form.displayName} maxLength={80} placeholder="Vacío = el nombre de tu negocio" onChange={(e) => set("displayName", e.target.value)} disabled={saving} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pro-category">Categoría *</Label>
          <Input
            id="pro-category"
            value={form.category}
            maxLength={40}
            placeholder="Ej. Plomería"
            onChange={(e) => set("category", e.target.value)}
            disabled={saving}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pro-headline">Título corto *</Label>
        <Input
          id="pro-headline"
          value={form.headline}
          maxLength={120}
          placeholder="Ej. Técnico en aires acondicionados con 8 años de experiencia"
          onChange={(e) => set("headline", e.target.value)}
          disabled={saving}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pro-bio">Sobre ti</Label>
        <Textarea id="pro-bio" rows={4} maxLength={1000} value={form.bio} onChange={(e) => set("bio", e.target.value)} disabled={saving} />
        <p className="text-right text-[10px] text-muted-foreground">{form.bio.length}/1000</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pro-skills">Habilidades (separadas por comas)</Label>
        <Input
          id="pro-skills"
          value={form.skills}
          placeholder="Ej. Instalación, mantenimiento, recarga de gas"
          onChange={(e) => set("skills", e.target.value)}
          disabled={saving}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="pro-years">Años de experiencia</Label>
          <Input id="pro-years" inputMode="numeric" value={form.yearsExperience} onChange={(e) => set("yearsExperience", onlyDigits(e.target.value))} disabled={saving} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pro-rate">Tarifa por hora (COP)</Label>
          <Input id="pro-rate" inputMode="numeric" value={form.hourlyRate} onChange={(e) => set("hourlyRate", onlyDigits(e.target.value))} disabled={saving} />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        La foto y el teléfono son los de tu cuenta: los cambias en{" "}
        <Link href="/configuracion" className="font-medium text-primary hover:underline">
          Configuración
        </Link>
        .
      </p>

      <div className="space-y-2">
        <Label>Desde dónde atiendes *</Label>
        <div className="relative h-[260px] overflow-hidden rounded-lg border border-border">
          <Map
            center={[form.longitude ?? DEFAULT_CENTER.longitude, form.latitude ?? DEFAULT_CENTER.latitude]}
            zoom={hasCoords ? 15 : 12}
            className="h-full w-full"
          >
            <MapControls position="top-right" />
            <MapClickHandler onClick={({ latitude, longitude }) => setForm((current) => ({ ...current, latitude, longitude }))} />
            {focus && <FlyTo latitude={focus.latitude} longitude={focus.longitude} zoom={focus.zoom} />}
            {hasCoords && (
              <MapMarker
                longitude={form.longitude as number}
                latitude={form.latitude as number}
                anchor="bottom"
                draggable
                onDragEnd={({ lat, lng }) => setForm((current) => ({ ...current, latitude: lat, longitude: lng }))}
              >
                <MarkerContent className="cursor-grab active:cursor-grabbing">
                  <Pin />
                </MarkerContent>
              </MapMarker>
            )}
          </Map>
          {!hasCoords && (
            <p className="pointer-events-none absolute inset-x-3 top-3 rounded-md bg-background/90 px-3 py-2 text-center text-xs text-muted-foreground shadow-sm">
              Haz clic en el mapa o usa tu ubicación actual
            </p>
          )}
        </div>
        <Button type="button" variant="outline" size="sm" className="gap-2" onClick={handleLocate} disabled={locating || saving}>
          {locating ? <Loader2 className="size-4 animate-spin" /> : <LocateFixed className="size-4" />}
          Usar mi ubicación actual
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="pro-address">Dirección o barrio (opcional)</Label>
          <Input id="pro-address" maxLength={255} value={form.address} onChange={(e) => set("address", e.target.value)} disabled={saving} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pro-radius">Hasta cuántos km te desplazas</Label>
          <Input
            id="pro-radius"
            inputMode="numeric"
            value={form.serviceRadiusKm}
            onChange={(e) => set("serviceRadiusKm", onlyDigits(e.target.value))}
            disabled={saving}
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Switch id="pro-available" checked={form.available} onCheckedChange={(value) => set("available", value)} disabled={saving} />
        <Label htmlFor="pro-available">Disponible para nuevos trabajos</Label>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving} className="gap-2">
          {saving && <Loader2 className="size-4 animate-spin" />}
          {isNew ? "Crear perfil" : "Guardar"}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
            Cancelar
          </Button>
        )}
      </div>
    </form>
  )
}

function ServicesCard({ services, onChange }: { services: Offering[]; onChange: (services: Offering[]) => void }) {
  const [editing, setEditing] = useState<Offering | "new" | null>(null)
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [priceFrom, setPriceFrom] = useState("")
  const [priceUnit, setPriceUnit] = useState<PriceUnit>("JOB")
  const [saving, setSaving] = useState(false)
  const [toDelete, setToDelete] = useState<Offering | null>(null)

  const open = (offering: Offering | "new") => {
    setEditing(offering)
    if (offering === "new") {
      setTitle("")
      setDescription("")
      setPriceFrom("")
      setPriceUnit("JOB")
    } else {
      setTitle(offering.title)
      setDescription(offering.description ?? "")
      setPriceFrom(offering.priceFrom != null ? String(offering.priceFrom) : "")
      setPriceUnit(offering.priceUnit ?? "JOB")
    }
  }

  const save = async () => {
    if (!editing || saving) return
    if (!title.trim()) {
      toast.error("Ponle un nombre al servicio")
      return
    }
    if (!priceFrom || Number(priceFrom) <= 0) {
      toast.error("Escribe un precio de referencia mayor a 0")
      return
    }
    const body = {
      title: title.trim(),
      description: description.trim() || null,
      priceFrom: Number(priceFrom),
      priceUnit,
    }
    setSaving(true)
    try {
      if (editing === "new") {
        const created = await createMyService(body)
        onChange([...services, created])
        toast.success("Servicio agregado")
      } else {
        const updated = await updateMyService(editing.id, body)
        onChange(services.map((item) => (item.id === updated.id ? updated : item)))
        toast.success("Servicio actualizado")
      }
      setEditing(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el servicio")
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    if (!toDelete || saving) return
    setSaving(true)
    try {
      await deleteMyService(toDelete.id)
      onChange(services.filter((item) => item.id !== toDelete.id))
      toast.success("Servicio eliminado")
      setToDelete(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar el servicio")
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-4" aria-labelledby="my-services-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="my-services-title" className="text-base font-semibold text-foreground">
          Mis servicios
        </h2>
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => open("new")} disabled={services.length >= MAX_SERVICES}>
          <Plus className="size-4" aria-hidden /> Agregar
        </Button>
      </div>
      {services.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Agrega lo que ofreces con un precio de referencia: los clientes contratan más cuando saben cuánto cuesta.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {services.map((service) => (
            <li key={service.id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">{service.title}</p>
                {service.description && <p className="mt-0.5 text-xs text-muted-foreground">{service.description}</p>}
                {service.priceFrom != null && (
                  <p className="mt-1 text-xs text-foreground">
                    Desde {formatCurrency(service.priceFrom)} {service.priceUnit ? PRICE_UNIT_LABEL[service.priceUnit] : ""}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 gap-1">
                <Button size="icon" variant="ghost" aria-label={`Editar ${service.title}`} onClick={() => open(service)}>
                  <Pencil className="size-4" />
                </Button>
                <Button size="icon" variant="ghost" aria-label={`Eliminar ${service.title}`} onClick={() => setToDelete(service)}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {services.length >= MAX_SERVICES && (
        <p className="mt-2 text-xs text-muted-foreground">Llegaste al máximo de {MAX_SERVICES} servicios.</p>
      )}

      <Dialog open={editing != null} onOpenChange={(value) => { if (!value && !saving) setEditing(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Nuevo servicio" : "Editar servicio"}</DialogTitle>
            <DialogDescription>El precio es de referencia; el precio final lo acuerdas con el cliente.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="svc-title">Nombre *</Label>
              <Input id="svc-title" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} disabled={saving} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="svc-desc">Descripción</Label>
              <Textarea id="svc-desc" rows={3} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} disabled={saving} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="svc-price">Desde (COP) *</Label>
                <Input id="svc-price" inputMode="numeric" value={priceFrom} onChange={(e) => setPriceFrom(onlyDigits(e.target.value))} disabled={saving} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="svc-unit">Se cobra</Label>
                <Select value={priceUnit} onValueChange={(value) => setPriceUnit(value as PriceUnit)} disabled={saving}>
                  <SelectTrigger id="svc-unit" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(PRICE_UNIT_LABEL) as PriceUnit[]).map((unit) => (
                      <SelectItem key={unit} value={unit}>
                        {PRICE_UNIT_LABEL[unit]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={() => void save()} disabled={saving} className="gap-2">
              {saving && <Loader2 className="size-4 animate-spin" />}
              Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={toDelete != null} onOpenChange={(value) => { if (!value && !saving) setToDelete(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar &quot;{toDelete?.title}&quot;?</AlertDialogTitle>
            <AlertDialogDescription>Los clientes ya no verán este servicio en tu ficha.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={saving}
              onClick={(event) => {
                event.preventDefault()
                void confirmDelete()
              }}
            >
              {saving ? "Eliminando..." : "Eliminar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}

function DeactivateCard({ onDeactivated }: { onDeactivated: () => void }) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const confirm = async () => {
    setSaving(true)
    try {
      await deactivateMyProfessionalProfile()
      toast.success("Servicios apagados. Ya no apareces en las búsquedas.")
      setOpen(false)
      onDeactivated()
      // DELETE /me apaga el módulo SERVICIOS: el menú lo oculta y te lleva a la tienda.
      void refreshBusinessModules()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo desactivar tu perfil")
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="rounded-xl border border-border p-4">
      <h2 className="text-sm font-semibold text-foreground">Apagar servicios</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Dejas de aparecer en las búsquedas y se oculta el menú de Servicios. Tus reseñas se conservan y puedes volver a activarlo en Configuración. Solo se puede si tu tienda está activa.
      </p>
      <Button variant="ghost" size="sm" className="mt-2 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setOpen(true)}>
        Apagar servicios
      </Button>
      <AlertDialog open={open} onOpenChange={(value) => { if (!value && !saving) setOpen(false) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Apagar tus servicios?</AlertDialogTitle>
            <AlertDialogDescription>
              Dejarás de aparecer en las búsquedas. Las contrataciones que ya tienes siguen en &quot;Contrataciones recibidas&quot;.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={saving}
              onClick={(event) => {
                event.preventDefault()
                void confirm()
              }}
            >
              {saving ? "Apagando..." : "Apagar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
