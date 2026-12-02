import { useToast } from '../../../shared/Toast.jsx';

/** Copy / share a volunteer's personal report link. */
export default function ReportLink({ volunteer, onRegenerate, origin = window.location.origin }) {
  const toast = useToast();
  const url = `${origin}${volunteer.reportLink}`;
  const message = `Hi ${volunteer.name}, report flood water here (no login needed): ${url}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.show('Link copied', 'success');
    } catch {
      window.prompt('Copy this link:', url);
    }
  }

  return (
    <div className="row small">
      <button type="button" onClick={copy} disabled={!volunteer.active}>
        Copy link
      </button>
      <a
        className="btn"
        href={`https://wa.me/${(volunteer.phone || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(message)}`}
        target="_blank"
        rel="noreferrer"
        aria-disabled={!volunteer.active}
      >
        WhatsApp
      </a>
      <button type="button" className="btn-link" onClick={onRegenerate} title="Old link stops working">
        New link
      </button>
    </div>
  );
}
