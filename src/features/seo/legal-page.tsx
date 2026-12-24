import { Link } from "@/ui/link";
import { EditorialHead } from "@/ui/editorial-head";
import { PageTitle } from "@/ui/page-title";
import { Prose } from "@/ui/prose";
import { QaList } from "@/ui/qa-list";
import { PageMain } from "@/ui/page-main";
import { SiteFoot } from "@/ui/site-foot";
import { SUPPORT_EMAIL, type LegalPageCopy, type SupportCopy } from "@/content/hubs";
import "./seo.css";
import { ForgetDevice } from "./forget-device";

/**
 * /privacy and /terms in either language: a title, one lead line, then plain sections. No
 * card, no rules, no columns; the type carries the hierarchy. The privacy page carries the
 * control that forgets this device.
 */
export function LegalPage({ copy, forget = false }: { copy: LegalPageCopy; forget?: boolean }) {
  return (
    <><PageMain>
      <PageTitle title={copy.h1} meta={copy.lead} />
      {copy.sections.map((section) => (
        <section key={section.h2}>
          <EditorialHead title={section.h2} />
          <Prose paragraphs={section.paragraphs} />
        </section>
      ))}
      {forget ? <ForgetDevice /> : null}
      <p className="t-body mail-line">
        {copy.mail}{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="ilink">
          {SUPPORT_EMAIL}
        </a>
        .
      </p>
      </PageMain><SiteFoot />
    </>
  );
}

/** /support: the same frame, with the answers as real details controls that open without JavaScript. */
export function SupportPage({ copy }: { copy: SupportCopy }) {
  return (
    <><PageMain>
      <PageTitle
        title={copy.h1}
        meta={
          <>
            {copy.write[0]}{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="ilink">
              {SUPPORT_EMAIL}
            </a>{" "}
            {copy.write[1]}
          </>
        }
      />
      <QaList open="details" items={copy.faq.map((f) => ({ q: f.q, a: f.a }))} />
      <p className="t-body mail-line">
        {copy.also[0]} <Link href="/privacy" className="ilink">{copy.privacy}</Link> {copy.also[1]} <Link href="/terms" className="ilink">{copy.terms}</Link>.
      </p>
      </PageMain><SiteFoot />
    </>
  );
}
