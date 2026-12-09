import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ImagePlus, Sparkles, Trash2 } from 'lucide-react';
import { Tabs } from '../components/tabs';
import { Button, Input, Loading, Notice } from '../components/ui';
import { api, apiBytes, errorMessage } from '../lib/api';
import { t } from '../lib/i18n';
import {
  photoAlbumLabels,
  photoAlbums,
  photoCaptionMax,
  photoMaxBytes,
  photoMaxCount,
  type PhotoAlbum,
} from '../../shared/business-profile';
import './business-gallery.css';

export type Photo = {
  id: string;
  caption: string;
  album: PhotoAlbum;
  mimeType: string;
  bytes: number;
  addedBy: 'owner' | 'agent';
  sourceUrl: string | null;
  position: number;
  createdAt: string;
};

type Filter = 'all' | PhotoAlbum;

const askText =
  'Find photos of my business on its website, maps listing and social pages, and add them to the Business gallery in the right album. Tell me where each one came from.';

export function PhotoImage({ photo }: { photo: Pick<Photo, 'id' | 'mimeType' | 'caption'> }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | null = null;
    apiBytes(`/api/business-profile/photos/${photo.id}`, photoMaxBytes, {
      signal: controller.signal,
      redirect: 'error',
    })
      .then((bytes) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(new Blob([bytes], { type: photo.mimeType }));
        setUrl(objectUrl);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setFailed(errorMessage(error));
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photo.id, photo.mimeType]);
  if (failed) return <span className="business-photo-missing">{failed}</span>;
  if (!url) return <span className="business-photo-missing">{t('Loading…')}</span>;
  return <img src={url} alt={photo.caption} decoding="async" />;
}

function Caption({
  photo,
  disabled,
  onSave,
}: {
  photo: Photo;
  disabled: boolean;
  onSave(caption: string): void;
}) {
  const [value, setValue] = useState(photo.caption);
  useEffect(() => setValue(photo.caption), [photo.caption]);
  const commit = () => {
    if (value.trim() !== photo.caption) onSave(value.trim());
  };
  return (
    <Input
      value={value}
      maxLength={photoCaptionMax}
      disabled={disabled}
      placeholder={t('Add a caption')}
      aria-label={t('Caption')}
      onChange={(event) => setValue(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit();
        if (event.key === 'Escape') setValue(photo.caption);
      }}
    />
  );
}

export function BusinessGallery({ active, onAsk }: { active: boolean; onAsk(text: string): void }) {
  const id = useId();
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const next = await api<{ photos: Photo[] }>('/api/business-profile');
      if (!mounted.current) return;
      setPhotos(next.photos);
      setLoadError('');
    } catch (failure) {
      if (mounted.current) setLoadError(errorMessage(failure));
    }
  }, []);

  useEffect(() => {
    if (active) void load();
  }, [active, load]);

  async function run(key: string, work: () => Promise<void>) {
    setBusy(key);
    setError('');
    try {
      await work();
    } catch (failure) {
      if (mounted.current) {
        setError(errorMessage(failure));
        await load();
      }
    } finally {
      if (mounted.current) setBusy(null);
    }
  }

  async function addPhotos(files: File[]) {
    setUploading(true);
    setError('');
    try {
      for (const file of files) {
        const form = new FormData();
        form.append('caption', '');
        form.append('album', filter === 'all' ? 'other' : filter);
        form.append('file', file);
        await api('/api/business-profile/photos', { method: 'POST', body: form });
      }
    } catch (failure) {
      if (mounted.current) setError(errorMessage(failure));
    } finally {
      await load();
      if (mounted.current) setUploading(false);
    }
  }

  const edit = (photo: Photo, change: { caption?: string; album?: PhotoAlbum }) =>
    run(photo.id, async () => {
      const next = await api<Photo>(`/api/business-profile/photos/${photo.id}`, {
        method: 'PATCH',
        body: JSON.stringify(change),
      });
      if (mounted.current)
        setPhotos((current) => current?.map((item) => (item.id === next.id ? next : item)) ?? null);
    });

  const move = (photo: Photo, step: -1 | 1) =>
    run(photo.id, async () => {
      if (!photos) return;
      const visible = photos.filter((item) => filter === 'all' || item.album === filter);
      const neighbour = visible[visible.indexOf(photo) + step];
      if (!neighbour) return;
      const ids = photos.map((item) => item.id);
      const from = ids.indexOf(photo.id);
      const to = ids.indexOf(neighbour.id);
      [ids[from], ids[to]] = [ids[to]!, ids[from]!];
      const next = await api<{ photos: Photo[] }>('/api/business-profile/photos/order', {
        method: 'PUT',
        body: JSON.stringify({ ids }),
      });
      if (mounted.current) setPhotos(next.photos);
    });

  const remove = (photo: Photo) =>
    run(photo.id, async () => {
      await api(`/api/business-profile/photos/${photo.id}`, { method: 'DELETE' });
      if (mounted.current)
        setPhotos((current) => current?.filter((item) => item.id !== photo.id) ?? null);
    });

  const counts = Object.fromEntries(
    photoAlbums.map((album) => [album, photos?.filter((photo) => photo.album === album).length]),
  ) as Record<PhotoAlbum, number | undefined>;
  const visible = photos?.filter((photo) => filter === 'all' || photo.album === filter) ?? [];
  const full = (photos?.length ?? 0) >= photoMaxCount;

  return (
    <div className="business-gallery">
      <div className="business-profile-actions secondary-heading-actions">
        <Button type="button" variant="outline" onClick={() => onAsk(askText)}>
          {t('Ask Soul to find photos')}
        </Button>
        <Button
          type="button"
          disabled={uploading || full || !photos}
          onClick={() => picker.current?.click()}
        >
          <ImagePlus size={16} strokeWidth={1.75} aria-hidden="true" />
          {uploading ? t('Adding…') : t('Add photos')}
        </Button>
        <input
          ref={picker}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          hidden
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = '';
            if (files.length) void addPhotos(files);
          }}
        />
      </div>
      {loadError && (
        <>
          <Notice>{loadError}</Notice>
          <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
            {t('Retry')}
          </Button>
        </>
      )}
      {!photos ? (
        !loadError && <Loading />
      ) : (
        <section className="business-card" aria-label={t('Gallery')}>
          <Tabs
            id={`${id}-albums`}
            panelId={`${id}-grid`}
            label={t('Albums')}
            variant="underline"
            size="compact"
            value={filter}
            items={[
              { value: 'all' as Filter, label: t('All'), count: photos.length },
              ...photoAlbums.map((album) => ({
                value: album as Filter,
                label: t(photoAlbumLabels[album]),
                count: counts[album],
              })),
            ]}
            onValueChange={setFilter}
          />
          <p className="business-gallery-hint">
            {t('{count} of {max} photos. Soul can use them for posts, campaigns and edits.', {
              count: photos.length,
              max: photoMaxCount,
            })}
          </p>
          {error && <Notice>{error}</Notice>}
          <div id={`${id}-grid`} role="tabpanel" aria-labelledby={`${id}-albums-${filter}`}>
            {visible.length === 0 ? (
              <p className="business-widget-empty">
                {filter === 'all'
                  ? t('No photos yet. Add your own or ask Soul to find them online.')
                  : t('No photos in this album yet.')}
              </p>
            ) : (
              <ul className="business-photos business-gallery-grid">
                {visible.map((photo, index) => {
                  const disabled = busy !== null;
                  return (
                    <li key={photo.id}>
                      <div className="business-gallery-frame">
                        <PhotoImage photo={photo} />
                        {photo.addedBy === 'agent' && (
                          <span className="business-gallery-badge">
                            <Sparkles size={12} strokeWidth={2} aria-hidden="true" />
                            {t('Added by Soul')}
                          </span>
                        )}
                      </div>
                      <div className="business-gallery-meta">
                        <Caption
                          photo={photo}
                          disabled={disabled}
                          onSave={(caption) => void edit(photo, { caption })}
                        />
                        <div className="business-gallery-row">
                          <select
                            className="input business-gallery-album"
                            value={photo.album}
                            disabled={disabled}
                            aria-label={t('Album')}
                            onChange={(event) =>
                              void edit(photo, { album: event.target.value as PhotoAlbum })
                            }
                          >
                            {photoAlbums.map((album) => (
                              <option key={album} value={album}>
                                {t(photoAlbumLabels[album])}
                              </option>
                            ))}
                          </select>
                          <div className="business-gallery-actions">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={disabled || index === 0}
                              aria-label={t('Move earlier')}
                              onClick={() => void move(photo, -1)}
                            >
                              <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={disabled || index === visible.length - 1}
                              aria-label={t('Move later')}
                              onClick={() => void move(photo, 1)}
                            >
                              <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="business-gallery-remove"
                              disabled={disabled}
                              aria-label={t('Remove {name}', { name: photo.caption || t('photo') })}
                              title={t('Remove')}
                              onClick={() => void remove(photo)}
                            >
                              <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
