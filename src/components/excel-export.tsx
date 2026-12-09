export function ExcelExport({ scope, appearance = "nav" }: { scope: string; appearance?: "nav" | "ops" | "admin" }) {
  const downloadClass = appearance === "admin" ? "admin-action-button" : undefined;
  return (
    <span className={`excel-export excel-export-${appearance}`}>
      <a className={downloadClass} href={`/api/reports/${scope}?format=xlsx`} download>Download Excel</a>
      <form action={`/api/reports/${scope}/live`} method="post">
        <button className={downloadClass} type="submit">Live Excel</button>
      </form>
    </span>
  );
}
