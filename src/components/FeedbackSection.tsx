import { bugReportUrl, featureRequestUrl, issuesUrl } from '../lib/links';

/** Bugs and ideas go to the project's GitHub issues. */
export function FeedbackSection() {
  const external = { target: '_blank', rel: 'noopener noreferrer' } as const;
  return (
    <section className="card">
      <h3>Feedback</h3>
      <p className="hint">
        Found a bug, or have an idea for the trainer? Reports and ideas are collected on the project's GitHub page, where
        you can also see what's already been reported. Posting needs a free GitHub account.
      </p>

      <div className="field">
        <div className="field-label">Something not working?</div>
        <a className="button primary" href={bugReportUrl()} {...external}>
          Report a bug
        </a>
        <div className="hint">Your device and browser are filled in for you; you can change or remove them before posting.</div>
      </div>

      <div className="field">
        <div className="field-label">Have an idea?</div>
        <a className="button" href={featureRequestUrl} {...external}>
          Suggest a feature
        </a>
      </div>

      <p className="hint">
        <a href={issuesUrl} {...external}>
          See existing reports and ideas
        </a>
      </p>
    </section>
  );
}
