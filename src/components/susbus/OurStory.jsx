import React from 'react';
import { Github } from 'lucide-react';

const REPO_URL = 'https://github.com/TejusBhasin/sus-or-bus';

export default function OurStory() {
  return (
    <section className="mt-10 border-t border-border pt-8">
      <h2 className="mb-3 text-base font-semibold">Our story</h2>
      <p className="text-sm leading-relaxed text-foreground/90">
        I&apos;m Tejus Bhasin, and I built Sus or Bus after my school was hacked over the summer. A teacher clicked a malicious
        link, which gave a bad actor access to that teacher&apos;s school email. From the teacher&apos;s account, the hacker
        emailed every student in the school, demanding money for a product that doesn&apos;t exist. Students lost real money, and I
        felt deeply troubled by this. Sus or Bus exists to stop scams like this before they start, by checking the links you
        click, the emails you receive, and the sites you browse.
      </p>
      <a
        href={REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
      >
        <Github className="w-4 h-4" />
        This project is open source — read the code on GitHub
      </a>
    </section>
  );
}