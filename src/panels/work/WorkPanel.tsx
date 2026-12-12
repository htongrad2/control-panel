import { Icon } from "../../shared/ui/Icons";

export function WorkPanel() {
  return <section aria-label="Рабочие модули">
    <p className="intro">Управление кофейным направлением</p>
    <a className="module-card" href="#/work/roadmap">
      <span className="module-icon"><Icon name="roadmap" /></span>
      <span><strong>Дорожная карта</strong><small>Направления, точки и действия</small></span>
      <Icon name="chevron" />
    </a>
  </section>;
}
