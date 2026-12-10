export function ProfilePhotos({
  photoUrl,
  coverUrl,
  saved = false,
  error = null,
}: {
  photoUrl?: string | null;
  coverUrl?: string | null;
  saved?: boolean;
  error?: string | null;
}) {
  return (
    <section id="profile-photos" className="profile-photos workspace-panel surface-card rounded-2xl p-5">
      <h2 className="text-lg font-semibold">Photos</h2>
      <div className="profile-cover">
        {coverUrl ? <img className="profile-cover-image" src={coverUrl} alt="" /> : null}
        <span className="profile-photo">
          {photoUrl ? <img src={photoUrl} alt="" /> : null}
        </span>
      </div>
      {saved ? <p role="status">Photos saved.</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      <form className="profile-photo-form" action="/api/profile/photos" method="post" encType="multipart/form-data">
        <label>
          <span>Profile photo</span>
          <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" />
        </label>
        <label>
          <span>Cover photo</span>
          <input name="cover" type="file" accept="image/jpeg,image/png,image/webp" />
        </label>
        <button className="button-primary min-h-11 rounded-full px-4 text-sm font-semibold" type="submit">Save photos</button>
      </form>
    </section>
  );
}
