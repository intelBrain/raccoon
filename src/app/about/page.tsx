export const revalidate = 60;

export default function AboutPage() {
  return (
    <article className="legal-document">
      <header className="legal-document-header">
        <h1>About us</h1>
      </header>
      <div className="space-y-3 px-6 py-8 leading-7 sm:px-10">
        <p>Raccoon is the hiring marketplace of Raccoon Technology Limited.</p>
        <p>A Future You Love</p>
        <p className="made-in-london">
          Made in London<img src="/uk-flag.svg" width={20} height={10} alt="United Kingdom" className="uk-flag" style={{ width: 20, height: 10 }} />
        </p>
        <p>International House, 50 Essex Street, London, UK.</p>
      </div>
    </article>
  );
}
