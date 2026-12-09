export function LetterheadBanner({
  kicker,
  name,
  title,
  issued,
  qrDataUrl,
  code,
}: {
  kicker: string;
  name: string;
  title: string;
  issued: string;
  qrDataUrl: string;
  code?: string | null;
}) {
  return (
    <header className="letterhead-banner">
      <div className="letterhead-copy">
        <img className="letterhead-logo" src="/raccoon-logo-on-dark.png" alt="" width={168} height={47} />
        <p className="letterhead-kicker">{kicker}</p>
        <h1>{name}</h1>
        {title ? <p className="letterhead-title">{title}</p> : null}
        {issued ? <p className="letterhead-issued">{issued}</p> : null}
      </div>
      <figure className="letterhead-sign">
        <img src={qrDataUrl} alt="" width={96} height={96} />
        <figcaption>
          <span>Electronic signature</span>
          {code ? <strong>{code}</strong> : null}
        </figcaption>
      </figure>
    </header>
  );
}
