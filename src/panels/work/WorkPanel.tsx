import { Icon } from "../../shared/ui/Icons";

export function WorkPanel() {
  return <section className="stack" aria-label="Рабочие модули">
    <a className="module-card" href="#/work/current">
      <span className="module-icon"><Icon name="current" /></span>
      <span><strong>Текущие дела</strong><small>Сегодня, неделя и месяц</small></span>
      <Icon name="chevron" />
    </a>
    <a className="module-card" href="#/work/roadmap">
      <span className="module-icon"><Icon name="roadmap" /></span>
      <span><strong>Дорожная карта</strong><small>Направления, точки и действия</small></span>
      <Icon name="chevron" />
    </a>
    <a className="module-card" href="#/work/history">
      <span className="module-icon"><Icon name="history" /></span>
      <span><strong>История</strong><small>Сохранённые отметки выполнения</small></span>
      <Icon name="chevron" />
    </a>
  </section>;
}
