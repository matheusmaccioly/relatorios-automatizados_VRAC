import Image from "next/image";
import type { ReactNode } from "react";
import { platformName } from "../../lib/branding";
import { PrimaryNavigation } from "./navigation";
import { ReportDownloads } from "./report-downloads";
import { isDemo } from "../../lib/vrac-auth";

export default function VracLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#conteudo" className="skip-link">Ir para o conteúdo</a>
      <header className="site-header">
        <div className="container header-content">
          <a className="site-brand" href="/vrac">
            <Image src="/vrac/branding/_puc_rio-H_mono_abr_rgb_23-10-18.png"
              alt="PUC-Rio" width={112} height={67} unoptimized />
            <span>{platformName}</span>
          </a>
          <PrimaryNavigation />
          {!isDemo() && <form action="/vrac/auth/sair" method="post">
            <button type="submit" className="button button-secondary">Sair</button>
          </form>}
        </div>
      </header>
      <ReportDownloads>{children}</ReportDownloads>
    </>
  );
}
