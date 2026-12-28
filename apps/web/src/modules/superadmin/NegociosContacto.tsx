import { Fragment, useEffect, useState } from 'react'
import { platformApi, type BusinessContactRow } from '@/lib/platform/api'
import { ROOT_DOMAIN, tenantUrl } from '@/lib/tenant'
import { useFetch, Avatar, Buscador, Card, Table, Loader, ErrorBox, PageHeader, Quien } from './ui'

// Negocios para el rol MARKETING: solo cómo contactar a cada negocio y dónde está su tienda. Sin estado, suscripción,
// ventas ni conteos, y sin ficha: el servidor tampoco se los da (GET /platform/business-contacts, ver
// apps/api/src/platform/contactos-negocios.ts).

const sinArroba = (v: string) => v.replace(/^@/, '')
const esUrl = (v: string) => /^https?:\/\//i.test(v)

const redes = (c: BusinessContactRow['contact']) =>
  [
    c.instagram && { red: 'Instagram', texto: esUrl(c.instagram) ? c.instagram : `@${sinArroba(c.instagram)}`, url: esUrl(c.instagram) ? c.instagram : `https://www.instagram.com/${sinArroba(c.instagram)}` },
    c.tiktok && { red: 'TikTok', texto: esUrl(c.tiktok) ? c.tiktok : `@${sinArroba(c.tiktok)}`, url: esUrl(c.tiktok) ? c.tiktok : `https://www.tiktok.com/@${sinArroba(c.tiktok)}` },
    c.facebook && { red: 'Facebook', texto: c.facebook, url: esUrl(c.facebook) ? c.facebook : `https://www.facebook.com/${c.facebook}` },
  ].filter((r): r is { red: string; texto: string; url: string } => !!r)

/**
 * Por dónde escribirle o adónde entrar: el nombre del canal y el enlace, alineados. Se toca el renglón entero. Si no
 * entra en uno, sigue abajo después de la arroba o de la barra, y no por la mitad de una palabra.
 */
function Canal({ nombre, url, principal, persona, texto }: { nombre?: string; url: string; principal?: boolean; persona?: string; texto: string }) {
  return (
    <a href={url} {...(!url.startsWith('mailto:') && { target: '_blank', rel: 'noreferrer' })} className="cl-canal" data-principal={principal ? '' : undefined}>
      {nombre && <span>{nombre} </span>}
      <b>
        {persona && <em>{persona} </em>}
        {(texto.match(/[^@/]+[@/]*|[@/]+/g) ?? []).map((parte, i) => <Fragment key={i}>{i > 0 && <wbr />}{parte}</Fragment>)}
      </b>
    </a>
  )
}

export function TabNegociosContacto() {
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300)
    return () => clearTimeout(t)
  }, [search])

  const { data, error } = useFetch(() => platformApi.businessContacts({ search: debounced, limit: 100 }), [debounced])

  return (
    <div className="sa-pantalla cl cl-contacto">
      <PageHeader title="Negocios" />

      <div className="sa-filtros">
        <div className="sa-herramientas">
          <Buscador valor={search} onCambiar={setSearch} placeholder="Nombre, dirección web, rubro o dueño" etiqueta="Buscar negocios" />
        </div>
      </div>

      {error ? (
        <ErrorBox msg="No se pudo cargar la lista de negocios." />
      ) : !data ? (
        <Loader />
      ) : (
        <Card noPad>
          <Table
            head={['Negocio', 'Dueño/a', 'Contacto de la tienda', 'Tienda']}
            alignRight={[]}
            rows={data.data.map((b) => {
              const wa = b.contact.whatsapp?.replace(/\D/g, '')
              const rs = redes(b.contact)
              const tieneContacto = b.contact.email || wa || rs.length > 0
              const contacto = (
                <>
                  {b.contact.email && <Canal nombre="Email" url={`mailto:${b.contact.email}`} texto={b.contact.email} />}
                  {wa && <Canal nombre="WhatsApp" url={`https://wa.me/${wa}`} principal texto={b.contact.whatsapp ?? ''} />}
                  {rs.map((r) => <Canal key={r.red} nombre={r.red} url={r.url} texto={r.texto} />)}
                </>
              )
              // En la tabla la columna ya dice qué son; en el celular lo dice cada renglón.
              const tienda = (nombre?: string) => (
                <>
                  <Canal nombre={nombre} url={tenantUrl(b.store.subdomain)} texto={`${b.store.subdomain}.${ROOT_DOMAIN}`} />
                  {b.store.customDomains.map((d) => <Canal key={d} nombre={nombre && 'Dominio'} url={`https://${d}`} texto={d} />)}
                </>
              )
              return {
                key: b.id,
                // En el celular va todo lo del contacto: esta pantalla es para eso.
                movil: {
                  imagen: <Avatar nombre={b.name} size={42} />,
                  titulo: b.name,
                  detalle: b.industry,
                  pie: (
                    <div className="cl-canales">
                      {b.owner ? <Canal nombre="Dueño/a" url={`mailto:${b.owner.email}`} persona={b.owner.name} texto={b.owner.email} /> : <span className="cl-canal"><span>Sin dueño/a</span></span>}
                      {tieneContacto && contacto}
                      {tienda('Tienda')}
                    </div>
                  ),
                },
                cells: [
                  <Quien key="n" nombre={b.name} detalle={b.industry} />,
                  b.owner ? (
                    <div key="o" className="cl-canales">
                      <span className="cl-suyo">{b.owner.name}</span>
                      <Canal url={`mailto:${b.owner.email}`} texto={b.owner.email} />
                    </div>
                  ) : <span key="o" className="sa-apagado">Sin dueño/a</span>,
                  tieneContacto ? <div key="c" className="cl-canales">{contacto}</div> : <span key="c" className="sa-apagado">Sin datos</span>,
                  <div key="t" className="cl-canales">{tienda()}</div>,
                ],
              }
            })}
          />
          <p className="sa-nota sa-total">
            {data.total === 1 ? '1 negocio' : `${data.total} negocios`}{data.total > data.data.length ? ` · se muestran los primeros ${data.data.length}` : ''}
          </p>
        </Card>
      )}
    </div>
  )
}
