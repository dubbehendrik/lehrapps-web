import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { appTags } from '../appRegistry';
import { filterQuery, readAppFilter, toggleTag } from '../lib/appNavigation';

export function SiteHeader() {
  const [compact, setCompact] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  useEffect(() => {
    // Hysteresis prevents header resizing from repeatedly toggling at one threshold.
    const update = () => setCompact(previous => window.scrollY > 160 ? true : window.scrollY < 24 ? false : previous);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!header.current) return;
    const update = () => document.documentElement.style.setProperty('--site-header-height', `${header.current!.getBoundingClientRect().height}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header.current);
    return () => observer.disconnect();
  }, []);
  const location = useLocation();
  const navigate = useNavigate();
  const filter = readAppFilter(location.search);
  const Title = location.pathname === '/' ? 'h1' : 'p';
  return <header ref={header} className={`site-header${compact ? ' is-compact' : ''}`}>
    <div className="site-heading">
      <div className="site-brand">
        <Title className="site-name">Lehr-Apps</Title>
        <p className="site-subtitle">Interaktive Lehrapps zur Applikations- und Verfahrenstechnik der Oberflächenbeschichtung</p>
      </div>
      <img src="/HSE-Logo.jpg" alt="Hochschule Esslingen" />
    </div>
    <nav className="hashtag-toolbar" aria-label="Programme nach Hashtags filtern">
      <button type="button" className="filter-disclosure" aria-expanded={filtersOpen}
        aria-controls="hashtag-options" onClick={() => setFiltersOpen(!filtersOpen)}>
        Filter{filter.tags.length ? ` (${filter.tags.length})` : ''} <span aria-hidden="true">{filtersOpen ? '−' : '+'}</span>
      </button>
      <div id="hashtag-options" className={`hashtag-buttons${filtersOpen ? ' is-open' : ''}`}>
        {appTags.map(tag => <button type="button" key={tag.id}
          className="hashtag-button" aria-pressed={filter.tags.includes(tag.id)}
          onClick={() => navigate('/' + filterQuery(toggleTag(filter, tag.id)))}>
          #{tag.label}
        </button>)}
      </div>
      <button type="button" className="filter-mode" aria-label={`Filterverknüpfung: ${filter.mode}. Auf ${filter.mode === 'AND' ? 'OR' : 'AND'} umschalten`}
        aria-pressed={filter.mode === 'OR'} title={filter.mode === 'AND' ? 'Alle gewählten Hashtags müssen zutreffen' : 'Mindestens ein gewählter Hashtag muss zutreffen'}
        onClick={() => navigate('/' + filterQuery({ ...filter, mode: filter.mode === 'AND' ? 'OR' : 'AND' }))}>
        <span>{filter.mode}</span><span className="filter-mode-description">{filter.mode === 'AND' ? 'Alle ausgewählten' : 'Mindestens einer'}</span>
      </button>
    </nav>
  </header>;
}
