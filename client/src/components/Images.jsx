import React, { useEffect, useRef, useState } from "react";
import { UserRound, Package } from "lucide-react";
import api from "../services/api";
import { Button, Field } from "./shared";
const photoUrl = (path, version) =>
  version
    ? `${api.defaults.baseURL.replace(/\/$/, "")}${path}?v=${encodeURIComponent(version)}`
    : "";
export const profilePhoto = (user) =>
  photoUrl("/profile/photo", user?.photo_version);
export const customerPhoto = (customer) =>
  photoUrl(`/customers/${customer.id}/photo`, customer.photo_version);
export const productPhoto = (p) =>
  photoUrl(`/products/${p.id}/photo`, p.photo_version);
export function Photo({ src, alt, avatar = false, large = false }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const Icon = avatar ? UserRound : Package;
  return (
    <span
      className={`photo ${avatar ? "avatar" : "product-photo"} ${large ? "photo-large" : ""}`}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          onError={() => setFailed(true)}
          loading="lazy"
        />
      ) : (
        <span
          className="photo-placeholder"
          role="img"
          aria-label={alt || "No photo"}
        >
          <Icon size={large ? 38 : 24} />
        </span>
      )}
    </span>
  );
}
export function PhotoInput({
  label,
  existing,
  value,
  onChange,
  onPending = () => {},
  busy,
  avatar = false,
}) {
  const [error, setError] = useState(""),
    [reading, setReading] = useState(false);
  const input = useRef(null),
    generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  async function choose(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const gen = ++generation.current;
    setError("");
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 2 * 1024 * 1024 ||
      !file.size
    ) {
      setError("Choose a JPEG, PNG or WebP image no larger than 2 MB.");
      e.target.value = "";
      return;
    }
    setReading(true);
    onPending(true);
    try {
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const decoded = new Image();
      decoded.src = data;
      await decoded.decode();
      if (decoded.naturalWidth > 8192 || decoded.naturalHeight > 8192)
        throw Error("Image dimensions exceed 8192 pixels.");
      if (generation.current === gen) onChange(data);
    } catch (e) {
      if (generation.current === gen) {
        setError("Could not read this image. Choose a valid, smaller photo.");
        if (input.current) input.current.value = "";
      }
    } finally {
      if (generation.current === gen) {
        setReading(false);
        onPending(false);
      }
    }
  }
  const src = value === undefined ? existing : value;
  function clear(next) {
    generation.current++;
    setReading(false);
    onPending(false);
    setError("");
    if (input.current) input.current.value = "";
    onChange(next);
  }
  return (
    <div className="photo-editor">
      <Photo src={src} alt={label + " preview"} avatar={avatar} large />
      <div className="photo-controls">
        <label className="field-label">
          <span>{label}</span>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={choose}
            disabled={busy || reading}
          />
        </label>
        <p className="hint">JPEG, PNG or WebP · maximum 2 MB.</p>
        {reading && <p role="status">Reading image…</p>}
        {error && (
          <p role="alert" className="alert error">
            {error}
          </p>
        )}
        <div className="inline-actions">
          {src && (
            <Button
              secondary
              disabled={busy || reading}
              onClick={() => clear(null)}
            >
              Remove photo
            </Button>
          )}
          {value !== undefined && (
            <Button
              secondary
              disabled={busy || reading}
              onClick={() => clear(undefined)}
            >
              Undo change
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
