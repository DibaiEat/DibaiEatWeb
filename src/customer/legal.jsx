import { AreaHeader } from "@/customer/components/home-ui";

/**
 * The facts only the owner knows. Fill them in before launch (and have a lawyer read both pages):
 * an empty one is simply left out of the text.
 */
export const COMPANY = {
  name: "",
  address: "",
  email: "",
  grievanceOfficer: "", // name and email
  courts: "", // e.g. "Bulandshahr, Uttar Pradesh"
  updated: "26 December 2026",
};

export function LegalPage({ title, children }) {
  return (
    <>
      <AreaHeader
        back
        showArea={false}
        title={title}
        subtitle={`Last updated: ${COMPANY.updated}`}
        art="chat"
      />
      <article className="mx-4 mb-8 rounded-[28px] bg-white px-5 pb-6 pt-1 shadow-[0_10px_34px_rgba(120,40,10,.08)] md:px-12 md:pb-10 md:pt-4 md:text-[16px] text-[15px] leading-7 text-ink-700 [&_a]:font-bold [&_a]:text-brand-600 [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:text-[19px] [&_h2]:font-extrabold [&_h2]:text-ink-900 [&_li]:mb-1.5 [&_p]:mb-3 [&_strong]:text-ink-900 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </article>
    </>
  );
}

/** How to reach us: the support chat always works, the rest when it is filled in. */
export function Contact() {
  return (
    <>
      <p>
        Write to us in the <a href="/support">support chat</a>
        {COMPANY.email ? (
          <>
            {" "}
            or at <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>
          </>
        ) : null}
        .
      </p>
      {COMPANY.name || COMPANY.address ? (
        <p>{[COMPANY.name, COMPANY.address].filter(Boolean).join(", ")}</p>
      ) : null}
      {COMPANY.grievanceOfficer ? <p>Grievance officer: {COMPANY.grievanceOfficer}</p> : null}
    </>
  );
}
