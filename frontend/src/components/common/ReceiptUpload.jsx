import React, { useEffect, useState } from 'react';
import { Download, Eye, ImagePlus, Trash2, Upload, X } from 'lucide-react';
import { attachmentService } from '../../services/attachmentService';
import { useToast } from '../../context/ToastContext';
import Modal from './Modal';

/**
 * Reusable image picker for bills / salary slips / receipts inside any Add or Edit form.
 */
export function ReceiptUploadField({ file, onChange, label = 'Bill / Receipt Scan (Optional)' }) {
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div className="form-group form-col-full">
      <label className="form-label">{label}</label>
      {preview ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: 10,
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-color)',
            background: 'var(--bg-secondary)',
          }}
        >
          <img
            src={preview}
            alt="Receipt preview"
            style={{ width: 58, height: 58, borderRadius: 8, objectFit: 'cover', border: '1px solid var(--border-strong)' }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="font-semibold" style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {file.name}
            </div>
            <div className="text-muted" style={{ fontSize: 11.5 }}>
              {(file.size / 1024).toFixed(0)} KB · Will upload when you save
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            onClick={() => onChange(null)}
            title="Remove selected image"
            style={{ color: 'var(--color-expense)' }}
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            padding: '14px 16px',
            borderRadius: 'var(--radius-md)',
            border: '1.5px dashed var(--border-strong)',
            background: 'var(--bg-main)',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            fontSize: 13,
            fontWeight: 500,
            transition: 'border-color 180ms ease, background 180ms ease',
          }}
        >
          <ImagePlus size={18} style={{ color: 'var(--color-primary)' }} />
          <span>Choose Bill / Receipt Image (JPG, PNG, WebP)</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            style={{ display: 'none' }}
            onChange={(e) => {
              const selected = e.target.files?.[0];
              if (selected) onChange(selected);
              e.target.value = '';
            }}
          />
        </label>
      )}
    </div>
  );
}

/**
 * Displays uploaded bills/receipts for any record with authenticated thumbnail loading,
 * full-screen lightbox viewer, upload-more button, download, and delete.
 */
export function ReceiptGallery({ entityType, entityId, title = 'Attached Bills & Scans', allowUpload = true }) {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [blobUrls, setBlobUrls] = useState({});
  const [loading, setLoading] = useState(false);
  const [viewingUrl, setViewingUrl] = useState(null);
  const [viewingName, setViewingName] = useState('');

  const load = async () => {
    if (!entityId) return;
    setLoading(true);
    try {
      const list = await attachmentService.list(entityType, entityId);
      setItems(list);
      const map = {};
      for (const item of list) {
        try {
          map[item.filename] = await attachmentService.fetchBlobUrl(item.url);
        } catch {
          // ignore individual failure
        }
      }
      setBlobUrls((prev) => {
        Object.values(prev).forEach((u) => URL.revokeObjectURL(u));
        return map;
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    return () => {
      setBlobUrls((prev) => {
        Object.values(prev).forEach((u) => URL.revokeObjectURL(u));
        return {};
      });
    };
  }, [entityType, entityId]);

  const handleUploadMore = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await attachmentService.upload(entityType, entityId, file);
      toast.success('Bill / receipt uploaded!');
      await load();
    } catch (err) {
      toast.error(err.userMessage || 'Upload failed.');
    } finally {
      e.target.value = '';
    }
  };

  const handleDelete = async (filename) => {
    try {
      await attachmentService.remove(entityType, entityId, filename);
      toast.success('Attachment removed.');
      await load();
    } catch (err) {
      toast.error(err.userMessage || 'Unable to delete attachment.');
    }
  };

  if (!entityId) return null;

  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>{title}</span>
        {allowUpload && (
          <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', height: 28, fontSize: 11.5 }}>
            <Upload size={13} /> Upload Scan
            <input type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }} onChange={handleUploadMore} />
          </label>
        )}
      </div>

      {loading ? (
        <p className="text-muted" style={{ fontSize: 12 }}>Loading attachments...</p>
      ) : items.length === 0 ? (
        <p className="text-muted" style={{ fontSize: 12.5, padding: '10px 12px', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)' }}>
          No bills or receipts uploaded yet.
        </p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 10 }}>
          {items.map((item) => {
            const src = blobUrls[item.filename];
            return (
              <div
                key={item.filename}
                style={{
                  position: 'relative',
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-secondary)',
                }}
              >
                {src ? (
                  <img
                    src={src}
                    alt={item.filename}
                    onClick={() => {
                      setViewingUrl(src);
                      setViewingName(item.filename);
                    }}
                    style={{ width: '100%', height: 92, objectFit: 'cover', display: 'block', cursor: 'pointer' }}
                  />
                ) : (
                  <div style={{ height: 92, display: 'grid', placeItems: 'center', fontSize: 11 }} className="text-muted">
                    Image
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-around', padding: 4, background: 'var(--bg-surface)' }}>
                  {src && (
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ border: 'none', padding: 4 }}
                      title="View full image"
                      onClick={() => {
                        setViewingUrl(src);
                        setViewingName(item.filename);
                      }}
                    >
                      <Eye size={13} />
                    </button>
                  )}
                  {src && (
                    <a
                      href={src}
                      download={item.filename}
                      className="btn-ghost"
                      style={{ padding: 4, display: 'inline-flex', color: 'var(--text-secondary)' }}
                      title="Download"
                    >
                      <Download size={13} />
                    </a>
                  )}
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ border: 'none', padding: 4, color: 'var(--color-expense)' }}
                    title="Delete"
                    onClick={() => handleDelete(item.filename)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox Preview */}
      <Modal
        isOpen={Boolean(viewingUrl)}
        onClose={() => setViewingUrl(null)}
        title="Bill / Receipt Preview"
        subtitle={viewingName}
        width={680}
        footer={
          viewingUrl && (
            <a href={viewingUrl} download={viewingName} className="btn btn-primary btn-sm">
              <Download size={14} /> Download Image
            </a>
          )
        }
      >
        {viewingUrl && (
          <img
            src={viewingUrl}
            alt={viewingName}
            style={{ width: '100%', maxHeight: '68vh', objectFit: 'contain', borderRadius: 10 }}
          />
        )}
      </Modal>
    </div>
  );
}
