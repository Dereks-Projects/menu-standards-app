/*
 * Location: menu-standards-app/src/app/(marketing)/about/page.tsx
 *
 * The about page (decision 115): six short sections that say what Menu
 * Standards is, how it thinks, who it is for, and who built it. Derek
 * approved the words on December 31, 2026. Change them only with him.
 *
 * - Anyone can open this page. "/about" is on the open list in
 *   src/lib/auth/access.ts, so the password gate lets it through. The page
 *   reads no storage and shows no client data.
 * - It states only what the product does today. A feature is named here
 *   once it is built, not before.
 * - The methodology section is a veiled look by design. It says what the
 *   method does for a restaurant, and never names the engine's steps, its
 *   models, or its prompts.
 * - Names, links, and the contact address come from src/config/site.ts.
 * - The words are kept as data, not typed between tags, so an apostrophe
 *   never needs an escape code and the lint check stays quiet.
 * - The folder name "(marketing)" is a Next.js route group. The brackets
 *   keep it out of the address, so this page is /about.
 * - Search engines are still blocked site-wide by src/app/layout.tsx until
 *   the landing page launches (decision 21).
 */

import type { Metadata } from "next";

import { siteConfig } from "@/config/site";

import styles from "./About.module.css";

export const metadata: Metadata = {
  title: "About",
  description:
    "What Menu Standards is, how it builds a food and beverage education program from a restaurant's own menus, and who is behind it.",
};

/** A link inside a sentence: another website, or the contact address. */
type TextLink = {
  readonly label: string;
  readonly href: string;
  readonly kind: "site" | "email";
};

/** One piece of a paragraph: plain words, or a link. */
type Part = string | TextLink;

type AboutSection = {
  /** Used in the page's address after "#", and to tie the heading to its section. */
  readonly id: string;
  readonly title: string;
  readonly paragraphs: readonly (readonly Part[])[];
};

const developerLink: TextLink = {
  label: siteConfig.developer.name,
  href: siteConfig.developer.url,
  kind: "site",
};

const companyLink: TextLink = {
  label: siteConfig.company.name,
  href: siteConfig.company.url,
  kind: "site",
};

const contactLink: TextLink = {
  label: siteConfig.contactEmail,
  href: `mailto:${siteConfig.contactEmail}`,
  kind: "email",
};

const SECTIONS: readonly AboutSection[] = [
  {
    id: "platform",
    title: "About the platform",
    paragraphs: [
      [
        "Menu Standards builds a food and beverage education program from a restaurant's own menus. Upload the menus, approve a one-page plan, and the platform produces lessons, flashcards, role play, quizzes, and an exam. Your team opens it on a phone through a private link, with no account and no app to install.",
      ],
    ],
  },
  {
    id: "methodology",
    title: "The methodology",
    paragraphs: [
      [
        "Every program begins with what is printed on your menu. The platform organizes each dish and drink the way a trainer would teach it, in language a server can use at the table. House terms and allergens are never guessed, and a person at the restaurant approves the program before the team sees it. The result is a world-class education program made from your menu.",
      ],
    ],
  },
  {
    id: "organization",
    title: "For the organization",
    paragraphs: [
      [
        "Menu Standards is built for groups as well as single restaurants. Each outlet receives its own edition, made from its own menus. A hotel or restaurant group can bring one standard of training to every property in its portfolio, while each team studies the menu it serves.",
      ],
    ],
  },
  {
    id: "developer",
    title: "About the developer",
    paragraphs: [
      [
        "Menu Standards is the work of ",
        developerLink,
        ", a hospitality professional and Advanced Sommelier who has spent decades training restaurant teams. He builds it at ",
        companyLink,
        ", his hospitality education and technology company.",
      ],
    ],
  },
  {
    id: "philosophy",
    title: "Philosophy",
    paragraphs: [
      [
        "Every restaurant team deserves a consistent, high level of education. Menu Standards uses advanced technology to deliver it, so the quality of training does not depend on who had time to teach that week.",
      ],
    ],
  },
  {
    id: "contact",
    title: "Contact",
    paragraphs: [["For a demonstration, or to talk about your properties, write to ", contactLink, "."]],
  },
];

function renderPart(part: Part, index: number) {
  if (typeof part === "string") {
    return part;
  }
  if (part.kind === "email") {
    return (
      <a key={index} href={part.href}>
        {part.label}
      </a>
    );
  }
  return (
    <a key={index} href={part.href} target="_blank" rel="noopener noreferrer">
      {part.label}
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  );
}

export default function AboutPage() {
  return (
    <div className={styles.page}>
      <article className={styles.card}>
        <h1 className={styles.title}>About {siteConfig.name}</h1>

        {SECTIONS.map((section) => {
          const headingId = `about-${section.id}`;
          return (
            <section key={section.id} id={section.id} aria-labelledby={headingId} className={styles.section}>
              <h2 id={headingId} className={styles.heading}>
                {section.title}
              </h2>
              <div className={styles.body}>
                {section.paragraphs.map((parts, paragraphIndex) => (
                  <p key={paragraphIndex}>{parts.map(renderPart)}</p>
                ))}
              </div>
            </section>
          );
        })}
      </article>
    </div>
  );
}
