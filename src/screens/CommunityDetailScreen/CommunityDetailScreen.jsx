import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Calendar, Camera, Check, Lock, LogOut, Pencil, Pin, PinOff, Trash2, UserPlus, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import {
  deleteCommunity,
  deleteCommunityImage,
  getCommunityById,
  getCommunityMembers,
  getMyCommunities,
  joinCommunity,
  leaveCommunity,
  pinCommunityPost,
  unpinCommunityPost,
  updateCommunity,
  updateCommunityImage
} from '../../services/communityService'
import { getPosts } from '../../services/postService'
import {
  CACHE_TTL,
  SHARED_CACHE_KEYS,
  fetchWithCache,
  getCachedData,
  invalidateCache,
  setCachedData
} from '../../utils/memoryCache'
import { goBackSafely } from '../../utils/navigationContext'
import { prepareAvatarFile } from '../../utils/imageOptimizer'
import PostComposer from '../../Components/Post/PostComposer'
import PostCard from '../../Components/Post/PostCard'
import Avatar from '../../Components/UI/Avatar'
import Alert from '../../Components/Alert/Alert'
import './CommunityDetailScreen.css'

function formatDate(dateString) {
  if (!dateString) return ''
  return new Date(dateString).toLocaleDateString('es-AR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  })
}

export default function CommunityDetailScreen() {
  const { community_id } = useParams()
  const navigate = useNavigate()
  const { user: currentUser } = useAuth()

  const communityCacheKey = `community:detail:${community_id}`
  const postsCacheKey = `community:posts:${community_id}`
  const initialCommCache = getCachedData(communityCacheKey)?.data
  const initialPostsCache = getCachedData(postsCacheKey)?.data

  const [community, setCommunity] = useState(() => initialCommCache ?? null)
  const [membershipRole, setMembershipRole] = useState(null)
  const [posts, setPosts] = useState(() => initialPostsCache?.posts ?? [])
  const [postsPage, setPostsPage] = useState(() => initialPostsCache?.page ?? 1)
  const [hasMorePosts, setHasMorePosts] = useState(() => Boolean(initialPostsCache?.hasMore))
  const [loadingMorePosts, setLoadingMorePosts] = useState(false)
  const [members, setMembers] = useState([])
  const [membersForbidden, setMembersForbidden] = useState(false)
  const [membersError, setMembersError] = useState(null)

  const [loading, setLoading] = useState(() => !initialCommCache)
  const [error, setError] = useState(null)
  const [membershipBusy, setMembershipBusy] = useState(false)
  const [membershipError, setMembershipError] = useState(null)

  const fileInputRef = useRef(null)
  const [editingImage, setEditingImage] = useState(false)
  const [pendingImageFile, setPendingImageFile] = useState(null)
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState('')
  const [removeImagePending, setRemoveImagePending] = useState(false)
  const [savingImage, setSavingImage] = useState(false)
  const [imageError, setImageError] = useState(null)

  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [deletingCommunity, setDeletingCommunity] = useState(false)
  const [deleteError, setDeleteError] = useState(null)

  const [editingDetails, setEditingDetails] = useState(false)
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [savingDetails, setSavingDetails] = useState(false)
  const [editDetailsError, setEditDetailsError] = useState(null)
  const [pinBusyId, setPinBusyId] = useState(null)
  const [pinError, setPinError] = useState(null)

  useEffect(() => {
    return () => {
      if (pendingPreviewUrl) {
        URL.revokeObjectURL(pendingPreviewUrl)
      }
    }
  }, [pendingPreviewUrl])

  const loadMembers = useCallback(async () => {
    try {
      setMembersError(null)
      setMembersForbidden(false)
      const res = await getCommunityMembers(community_id)
      setMembers(res.data?.members ?? [])
    } catch (err) {
      if (err.status === 403) {
        setMembersForbidden(true)
        setMembers([])
      } else {
        setMembersError(err.message || 'No se pudieron cargar los miembros.')
      }
    }
  }, [community_id])

  useEffect(() => {
    let isMounted = true
    const detailKey = `community:detail:${community_id}`
    const commPostsKey = `community:posts:${community_id}`
    const cachedDetail = getCachedData(detailKey)?.data
    const cachedPosts = getCachedData(commPostsKey)?.data

    async function loadCommunityDetail() {
      try {
        if (!cachedDetail) setLoading(true)
        setError(null)
        setMembershipError(null)

        const [commData, myList, postsPayload] = await Promise.all([
          fetchWithCache(
            detailKey,
            async () => {
              const res = await getCommunityById(community_id)
              return res.data?.community ?? null
            },
            { ttlMs: CACHE_TTL.COMMUNITIES }
          ),
          fetchWithCache(
            SHARED_CACHE_KEYS.COMMUNITIES_ME,
            async () => {
              const res = await getMyCommunities()
              return res.data?.communities ?? []
            },
            { ttlMs: CACHE_TTL.COMMUNITIES }
          ),
          fetchWithCache(
            commPostsKey,
            async () => {
              const res = await getPosts({ community_id, page: 1, limit: 20 })
              return {
                posts: res.data?.posts ?? [],
                page: 1,
                hasMore: Boolean(res.data?.pagination?.has_more)
              }
            },
            { ttlMs: CACHE_TTL.FEED }
          ),
          loadMembers()
        ])

        if (!isMounted) return

        setCommunity(commData)

        const myMembership = myList.find((c) => c._id === community_id)
        setMembershipRole(myMembership ? myMembership.rol || 'user' : null)

        setPosts(postsPayload.posts)
        setPostsPage(postsPayload.page ?? 1)
        setHasMorePosts(postsPayload.hasMore)
      } catch (err) {
        if (isMounted && !cachedDetail && !cachedPosts) {
          setError(err.message || 'No se pudo cargar la comunidad.')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadCommunityDetail()

    return () => {
      isMounted = false
    }
  }, [community_id, loadMembers])

  async function handleJoin() {
    try {
      setMembershipBusy(true)
      setMembershipError(null)
      await joinCommunity(community_id)
      invalidateCache('feed:posts')
      invalidateCache('communities:me')
      setMembershipRole('user')
      await loadMembers()
    } catch (err) {
      setMembershipError(err.message || 'No se pudo unir a la comunidad.')
    } finally {
      setMembershipBusy(false)
    }
  }

  async function handleLeave() {
    try {
      setMembershipBusy(true)
      setMembershipError(null)
      await leaveCommunity(community_id)
      invalidateCache('feed:posts')
      invalidateCache('communities:me')
      setMembershipRole(null)
      setMembers([])
      setMembersForbidden(true)
    } catch (err) {
      setMembershipError(err.message || 'No se pudo abandonar la comunidad.')
    } finally {
      setMembershipBusy(false)
    }
  }

  async function handleLoadMorePosts() {
    if (loadingMorePosts || !hasMorePosts || !community_id) return

    try {
      setLoadingMorePosts(true)
      const nextPage = postsPage + 1
      const res = await getPosts({ community_id, page: nextPage, limit: 20 })
      const incoming = res.data?.posts ?? []
      const nextHasMore = Boolean(res.data?.pagination?.has_more)
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p._id))
        const merged = [...prev, ...incoming.filter((p) => !seen.has(p._id))]
        setCachedData(
          `community:posts:${community_id}`,
          { posts: merged, page: nextPage, hasMore: nextHasMore },
          CACHE_TTL.FEED
        )
        return merged
      })
      setPostsPage(nextPage)
      setHasMorePosts(nextHasMore)
    } catch {
      // Mantiene las publicaciones ya cargadas
    } finally {
      setLoadingMorePosts(false)
    }
  }

  function handlePostCreated(newPost) {
    setPosts((prev) => [newPost, ...prev])
  }

  function handlePostUpdated(updatedPost) {
    setPosts((prev) =>
      prev.map((item) => (item._id === updatedPost._id ? updatedPost : item))
    )
  }

  function handlePostDeleted(deletedPostId) {
    setPosts((prev) => prev.filter((item) => item._id !== deletedPostId))
  }

  const isMember = Boolean(membershipRole)
  const isOwner = membershipRole === 'owner'

  function openImageEditor() {
    setEditingImage(true)
    setPendingImageFile(null)
    setPendingPreviewUrl('')
    setRemoveImagePending(false)
    setImageError(null)
  }

  function closeImageEditor() {
    setEditingImage(false)
    setPendingImageFile(null)
    setPendingPreviewUrl('')
    setRemoveImagePending(false)
    setImageError(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  async function handleSelectImage(event) {
    const file = event.target.files?.[0]
    if (!file) return

    try {
      setImageError(null)
      const optimized = await prepareAvatarFile(file)
      const nextUrl = URL.createObjectURL(optimized)
      setPendingImageFile(optimized)
      setPendingPreviewUrl(nextUrl)
      setRemoveImagePending(false)
    } catch (err) {
      setImageError(err.message || 'No se pudo procesar la imagen seleccionada.')
    } finally {
      event.target.value = ''
    }
  }

  function handleMarkRemoveImage() {
    setPendingImageFile(null)
    setPendingPreviewUrl('')
    setRemoveImagePending(true)
    setImageError(null)
  }

  async function handleSaveImage() {
    if (savingImage || !community?._id) return

    try {
      setSavingImage(true)
      setImageError(null)

      if (pendingImageFile) {
        const res = await updateCommunityImage(community._id, pendingImageFile)
        if (res.data?.community) {
          setCommunity(res.data.community)
        }
      } else if (removeImagePending && community.imagen_url) {
        const res = await deleteCommunityImage(community._id)
        if (res.data?.community) {
          setCommunity(res.data.community)
        }
      }

      closeImageEditor()
    } catch (err) {
      setImageError(err.message || 'No se pudo actualizar la imagen de la comunidad.')
    } finally {
      setSavingImage(false)
    }
  }

  function openDetailsEditor() {
    if (!community) return
    setEditName(community.nombre || '')
    setEditDescription(community.descripcion || '')
    setEditDetailsError(null)
    setEditingDetails(true)
  }

  function closeDetailsEditor() {
    setEditingDetails(false)
    setEditDetailsError(null)
  }

  async function handleSaveDetails(event) {
    event.preventDefault()
    if (savingDetails || !community?._id) return

    const trimmedName = editName.trim()
    const trimmedDescription = editDescription.trim()

    if (!trimmedName) {
      setEditDetailsError('El nombre de la comunidad es obligatorio.')
      return
    }
    if (trimmedName.length > 50) {
      setEditDetailsError('El nombre no puede superar los 50 caracteres.')
      return
    }
    if (trimmedDescription.length > 1000) {
      setEditDetailsError('La descripcion no puede superar los 1000 caracteres.')
      return
    }

    try {
      setSavingDetails(true)
      setEditDetailsError(null)
      const res = await updateCommunity(community._id, {
        nombre: trimmedName,
        descripcion: trimmedDescription
      })
      if (res.data?.community) {
        setCommunity(res.data.community)
      }
      setEditingDetails(false)
    } catch (err) {
      setEditDetailsError(err.message || 'No se pudo actualizar la comunidad.')
    } finally {
      setSavingDetails(false)
    }
  }

  async function handleConfirmDeleteCommunity() {
    if (deletingCommunity || !community?._id) return

    try {
      setDeletingCommunity(true)
      setDeleteError(null)
      await deleteCommunity(community._id)
      invalidateCache('feed:posts')
      invalidateCache('communities:me')
      invalidateCache('communities:all')
      setShowDeleteModal(false)
      navigate('/communities', { replace: true })
    } catch (err) {
      setDeleteError(err.message || 'No se pudo eliminar la comunidad.')
    } finally {
      setDeletingCommunity(false)
    }
  }

  const displayedCommunityImage = editingImage
    ? removeImagePending
      ? ''
      : pendingPreviewUrl || community?.imagen_url || ''
    : community?.imagen_url || ''

  return (
    <section className='loop-page'>
      <button
        type='button'
        className='community-detail__back'
        onClick={() => goBackSafely(navigate, '/communities')}
      >
        <ArrowLeft size={16} />
        <span>Volver</span>
      </button>

      {loading && (
        <div className='loop-empty'>
          <p className='loop-empty__text'>Cargando comunidad...</p>
        </div>
      )}

      {!loading && error && <Alert variant='error'>{error}</Alert>}

      {!loading && !error && community && (
        <>
          <header className='community-hero'>
            <div className='community-hero__top'>
              <div className='community-hero__identity'>
                <Avatar
                  name={community.nombre}
                  avatarUrl={displayedCommunityImage}
                  size='lg'
                />
                <div>
                  <h1 className='community-hero__title'>{community.nombre}</h1>
                  <div className='community-hero__meta'>
                    {community.fk_id_creador?.nombre && (
                      <span>Creada por {community.fk_id_creador.nombre}</span>
                    )}
                    {community.fecha_creacion && (
                      <span className='community-hero__date'>
                        <Calendar size={13} />
                        {formatDate(community.fecha_creacion)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className='community-hero__actions'>
                {isOwner && !editingImage && !editingDetails && (
                  <>
                    <button
                      type='button'
                      className='community-card__btn'
                      onClick={openDetailsEditor}
                    >
                      <Pencil size={14} />
                      <span>Editar</span>
                    </button>
                    <button
                      type='button'
                      className='community-card__btn'
                      onClick={openImageEditor}
                    >
                      <Camera size={14} />
                      <span>Editar imagen</span>
                    </button>
                    <button
                      type='button'
                      className='community-card__btn community-card__btn--danger'
                      onClick={() => {
                        setDeleteError(null)
                        setShowDeleteModal(true)
                      }}
                    >
                      <Trash2 size={14} />
                      <span>Eliminar comunidad</span>
                    </button>
                  </>
                )}
                {isMember ? (
                  <>
                    <span className='community-card__badge'>
                      <Check size={14} />
                      <span>{membershipRole === 'owner' ? 'Miembro · Owner' : 'Miembro'}</span>
                    </span>
                    <button
                      type='button'
                      className='community-card__btn community-card__btn--danger'
                      onClick={handleLeave}
                      disabled={membershipBusy}
                    >
                      <LogOut size={14} />
                      <span>{membershipBusy ? 'Saliendo...' : 'Abandonar'}</span>
                    </button>
                  </>
                ) : (
                  <button
                    type='button'
                    className='community-card__btn community-card__btn--primary'
                    onClick={handleJoin}
                    disabled={membershipBusy}
                  >
                    <UserPlus size={14} />
                    <span>{membershipBusy ? 'Uniendo...' : 'Unirme'}</span>
                  </button>
                )}
              </div>
            </div>

            {community.descripcion && !editingDetails && (
              <p className='community-hero__description'>{community.descripcion}</p>
            )}

            {isOwner && editingDetails && (
              <form className='community-edit-form' onSubmit={handleSaveDetails}>
                <div className='community-edit-form__field'>
                  <label htmlFor='edit-community-name' className='community-edit-form__label'>
                    Nombre
                  </label>
                  <input
                    id='edit-community-name'
                    type='text'
                    className='community-edit-form__input'
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    maxLength={50}
                    required
                    disabled={savingDetails}
                  />
                </div>

                <div className='community-edit-form__field'>
                  <label htmlFor='edit-community-desc' className='community-edit-form__label'>
                    Descripcion
                  </label>
                  <textarea
                    id='edit-community-desc'
                    className='community-edit-form__textarea'
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    maxLength={1000}
                    rows={3}
                    disabled={savingDetails}
                  />
                </div>

                {editDetailsError && <Alert variant='error'>{editDetailsError}</Alert>}

                <div className='community-edit-form__actions'>
                  <button
                    type='button'
                    className='community-card__btn'
                    onClick={closeDetailsEditor}
                    disabled={savingDetails}
                  >
                    <X size={14} />
                    <span>Cancelar</span>
                  </button>
                  <button
                    type='submit'
                    className='community-card__btn community-card__btn--primary'
                    disabled={savingDetails}
                  >
                    <Check size={14} />
                    <span>{savingDetails ? 'Guardando...' : 'Guardar cambios'}</span>
                  </button>
                </div>
              </form>
            )}

            {isOwner && editingImage && (
              <div className='community-image-editor'>
                <input
                  id='community-detail-image'
                  name='community_image'
                  ref={fileInputRef}
                  type='file'
                  accept='image/jpeg,image/png,image/webp'
                  onChange={handleSelectImage}
                  hidden
                />

                <div className='community-image-editor__controls'>
                  <button
                    type='button'
                    className='community-card__btn'
                    onClick={() => fileInputRef.current?.click()}
                    disabled={savingImage}
                  >
                    <Camera size={14} />
                    <span>Seleccionar imagen</span>
                  </button>

                  {(community.imagen_url || pendingPreviewUrl) && !removeImagePending && (
                    <button
                      type='button'
                      className='community-card__btn community-card__btn--danger'
                      onClick={handleMarkRemoveImage}
                      disabled={savingImage}
                    >
                      <Trash2 size={14} />
                      <span>Quitar imagen</span>
                    </button>
                  )}

                  <button
                    type='button'
                    className='community-card__btn'
                    onClick={closeImageEditor}
                    disabled={savingImage}
                  >
                    <X size={14} />
                    <span>Cancelar</span>
                  </button>

                  <button
                    type='button'
                    className='community-card__btn community-card__btn--primary'
                    onClick={handleSaveImage}
                    disabled={savingImage || (!pendingImageFile && !removeImagePending)}
                  >
                    <Check size={14} />
                    <span>{savingImage ? 'Guardando...' : 'Guardar'}</span>
                  </button>
                </div>

                {imageError && <Alert variant='error'>{imageError}</Alert>}
              </div>
            )}

            {membershipError && <Alert variant='error'>{membershipError}</Alert>}
          </header>

          <section className='community-section'>
            <h2 className='community-section__title'>Publicaciones</h2>

            {isMember ? (
              <PostComposer
                communityId={community._id}
                placeholder={`Publicar en ${community.nombre}...`}
                onPostCreated={handlePostCreated}
              />
            ) : (
              <div className='community-notice'>
                <span>Unite a esta comunidad para publicar aqui.</span>
              </div>
            )}

            {posts.length === 0 ? (
              <div className='loop-empty'>
                <p className='loop-empty__text'>
                  Todavia no hay publicaciones en esta comunidad.
                </p>
              </div>
            ) : (
              <div className='loop-page'>
                {pinError && <Alert variant='error'>{pinError}</Alert>}

                {(() => {
                  const pinnedId = community?.fk_id_publicacion_fijada
                    ? String(community.fk_id_publicacion_fijada._id || community.fk_id_publicacion_fijada)
                    : null
                  const pinnedPost = pinnedId ? posts.find((p) => String(p._id) === pinnedId) : null
                  const regularPosts = pinnedPost
                    ? posts.filter((p) => String(p._id) !== pinnedId)
                    : posts
                  const orderedPosts = pinnedPost ? [pinnedPost, ...regularPosts] : regularPosts

                  return orderedPosts.map((post, idx) => {
                    const isPinned = Boolean(pinnedId && String(post._id) === pinnedId)
                    const isBusy = pinBusyId === post._id
                    return (
                      <div
                        key={post._id}
                        className={`community-post-item${isPinned ? ' community-post-item--pinned' : ''}`}
                      >
                        {(isPinned || isOwner) && (
                          <div className='community-post-pin-bar'>
                            {isPinned ? (
                              <span className='community-post-pin-badge'>
                                <Pin size={13} strokeWidth={2.2} />
                                <span>Publicacion fijada</span>
                              </span>
                            ) : (
                              <span />
                            )}

                            {isOwner && (
                              <button
                                type='button'
                                className='community-post-pin-btn'
                                disabled={Boolean(pinBusyId)}
                                onClick={async () => {
                                  try {
                                    setPinBusyId(post._id)
                                    setPinError(null)
                                    const res = isPinned
                                      ? await unpinCommunityPost(community_id)
                                      : await pinCommunityPost(community_id, post._id)
                                    if (res.data?.community) {
                                      setCommunity(res.data.community)
                                    }
                                  } catch (err) {
                                    setPinError(err.message || 'No se pudo actualizar la publicacion fijada.')
                                  } finally {
                                    setPinBusyId(null)
                                  }
                                }}
                              >
                                {isPinned ? <PinOff size={13} /> : <Pin size={13} />}
                                <span>
                                  {isBusy
                                    ? 'Actualizando...'
                                    : isPinned
                                      ? 'Desfijar'
                                      : 'Fijar'}
                                </span>
                              </button>
                            )}
                          </div>
                        )}

                        <PostCard
                          post={post}
                          viewerPosts={orderedPosts}
                          viewerIndex={idx}
                          onPostUpdated={handlePostUpdated}
                          onPostDeleted={(deletedId) => {
                            handlePostDeleted(deletedId)
                            if (pinnedId && String(deletedId) === pinnedId) {
                              setCommunity((prev) =>
                                prev ? { ...prev, fk_id_publicacion_fijada: null } : prev
                              )
                            }
                          }}
                        />
                      </div>
                    )
                  })
                })()}

                {hasMorePosts && (
                  <div className='loop-empty'>
                    <button
                      type='button'
                      className='post-card__action-pill'
                      onClick={handleLoadMorePosts}
                      disabled={loadingMorePosts}
                    >
                      {loadingMorePosts ? 'Cargando...' : 'Cargar mas publicaciones'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          <section className='community-section'>
            <h2 className='community-section__title'>Miembros</h2>

            {membersForbidden ? (
              <div className='community-notice'>
                <Lock size={16} />
                <span>Debes unirte a esta comunidad para ver la lista de miembros.</span>
              </div>
            ) : membersError ? (
              <Alert variant='error'>{membersError}</Alert>
            ) : members.length === 0 ? (
              <div className='loop-empty'>
                <p className='loop-empty__text'>No hay miembros registrados.</p>
              </div>
            ) : (
              <ul className='community-members-list'>
                {members.map((member) => (
                  <li key={member._id} className='community-member-item'>
                    {member.fk_id_usuario?._id ? (
                      <Link
                        to={
                          currentUser?._id === member.fk_id_usuario._id
                            ? '/profile'
                            : `/users/${member.fk_id_usuario._id}`
                        }
                        className='community-member-item__name'
                        style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '10px' }}
                      >
                        <Avatar
                          name={member.fk_id_usuario.nombre || 'Usuario'}
                          avatarUrl={member.fk_id_usuario.avatar_url}
                          size='sm'
                        />
                        <span>
                          {member.fk_id_usuario.nombre || 'Usuario'}
                          {member.fk_id_usuario.username && (
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem', fontWeight: 400 }}>
                              {' '}@{member.fk_id_usuario.username}
                            </span>
                          )}
                        </span>
                      </Link>
                    ) : (
                      <span className='community-member-item__name'>Usuario</span>
                    )}
                    <span className='community-member-item__role'>
                      {member.rol}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {showDeleteModal && (
            <div
              className='community-delete-modal__backdrop'
              role='dialog'
              aria-modal='true'
              aria-labelledby='delete-community-title'
            >
              <div className='community-delete-modal'>
                <h2 id='delete-community-title' className='community-delete-modal__title'>
                  Eliminar comunidad
                </h2>
                <p className='community-delete-modal__text'>
                  ¿Seguro que quer&eacute;s eliminar <strong>{community.nombre}</strong>? Esta
                  acci&oacute;n es irreversible y eliminar&aacute; sus membres&iacute;as y
                  publicaciones asociadas.
                </p>

                {deleteError && <Alert variant='error'>{deleteError}</Alert>}

                <div className='community-delete-modal__actions'>
                  <button
                    type='button'
                    className='community-card__btn'
                    onClick={() => setShowDeleteModal(false)}
                    disabled={deletingCommunity}
                  >
                    Cancelar
                  </button>
                  <button
                    type='button'
                    className='community-card__btn community-card__btn--danger'
                    onClick={handleConfirmDeleteCommunity}
                    disabled={deletingCommunity}
                  >
                    {deletingCommunity ? 'Eliminando...' : 'Eliminar definitivamente'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}
