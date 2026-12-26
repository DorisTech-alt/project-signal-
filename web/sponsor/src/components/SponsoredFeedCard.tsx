import type { FeedAd } from '../services/productApi';
import '../styles/feed-ads.css';

// Native in-feed sponsor card. The visible label is always the campaign label
// ("Sponsored" or "Promoted") and the destination link is validated HTTPS with
// safe external-link attributes.
export default function SponsoredFeedCard({ ad }: { ad: FeedAd }) {
  return <article className="sponsored-feed-card" aria-label={`${ad.label}: ${ad.headline}`}>
    <div className="sponsored-feed-card-top">
      <span className="sponsored-feed-label">{ad.label}</span>
      <span className="sponsored-feed-sponsor">{ad.sponsor_name}</span>
    </div>
    <h3 className="sponsored-feed-headline">{ad.headline}</h3>
    <p className="sponsored-feed-body">{ad.body}</p>
    <a className="sponsored-feed-cta" href={ad.destination_url} target="_blank" rel="noopener noreferrer nofollow sponsored">{ad.cta_label}</a>
  </article>;
}