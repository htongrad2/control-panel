import { EmptyPanel } from "../../shared/ui/EmptyPanel";
import { Icon } from "../../shared/ui/Icons";

export function WorkPanel() {
  return <section aria-label="Рабочие модули">
    <p className="intro">Управление кофейным направлением</p>
    <a className="module-card" href="#/work/roadmap">
      <span className="module-icon"><Icon name="roadmap" /></span>
      <span><strong>Дорожная карта</strong><small>Планирование и контроль · готовится к реализации</small></span>
      <Icon name="chevron" />
    </a>
  </section>;
}
export function RoadmapPreview() {
  return <EmptyPanel title="Дорожная карта" description="Структура модуля утверждена. Текущие дела, семь направлений и история появятся после подключения локального хранилища. Пока здесь нет рабочих записей." />;
}
