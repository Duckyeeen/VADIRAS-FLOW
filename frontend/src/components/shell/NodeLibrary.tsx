import React, { useMemo, useState } from 'react';
import {
  Bell,
  Bot,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleStop,
  ClipboardList,
  Filter,
  GitBranch,
  Hourglass,
  PlayCircle,
  Plug,
  Search,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { NodeRegistryItem, NodeStepType } from '../../types/backend';

export const NODE_DRAG_MIME = 'application/vadiras-node-type';

interface CategoryGroup {
  id: 'control' | 'ai' | 'human' | 'integration';
  title: string;
  types: NodeStepType[];
}

const CATEGORIES: CategoryGroup[] = [
  { id: 'control', title: 'ĐIỀU KHIỂN', types: ['TRIGGER', 'CONDITION', 'END'] },
  { id: 'ai', title: 'TRÍ TUỆ AI', types: ['CLASSIFY', 'AI_ANALYSIS', 'AGENT_TASK'] },
  { id: 'human', title: 'CON NGƯỜI & QUẢN TRỊ', types: ['HUMAN_TASK', 'APPROVAL', 'NOTIFICATION'] },
  { id: 'integration', title: 'TÍCH HỢP & XÁC MINH', types: ['CONNECTOR_ACTION', 'WAIT_EVENT', 'VERIFICATION'] },
];

export const NODE_ICON_META: Record<NodeStepType, { name: string; icon: LucideIcon }> = {
  TRIGGER: { name: 'Khởi phát', icon: PlayCircle },
  CONDITION: { name: 'Rẽ nhánh', icon: GitBranch },
  END: { name: 'Kết thúc', icon: CircleStop },
  CLASSIFY: { name: 'Phân loại', icon: Filter },
  AI_ANALYSIS: { name: 'Phân tích AI', icon: BrainCircuit },
  AGENT_TASK: { name: 'Tác vụ AI', icon: Bot },
  HUMAN_TASK: { name: 'Đầu việc', icon: ClipboardList },
  APPROVAL: { name: 'Phê duyệt', icon: ShieldCheck },
  NOTIFICATION: { name: 'Thông báo', icon: Bell },
  CONNECTOR_ACTION: { name: 'Kết nối', icon: Plug },
  WAIT_EVENT: { name: 'Chờ sự kiện', icon: Hourglass },
  VERIFICATION: { name: 'Kiểm chứng', icon: CheckCircle2 },
};

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export interface NodeLibraryProps {
  items: NodeRegistryItem[];
  search: string;
  onSearchChange: (val: string) => void;
  onAddStep: (item: NodeRegistryItem) => void;
  onCollapse?: () => void;
  className?: string;
}

/**
 * 3-Column Icon Grid Node Library matching approved Stitch design `d752280f5dcb462c9f558a534d77c771`.
 */
export const NodeLibrary: React.FC<NodeLibraryProps> = ({
  items,
  search,
  onSearchChange,
  onAddStep,
  onCollapse,
  className = '',
}) => {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [draggingType, setDraggingType] = useState<NodeStepType | null>(null);

  const mapByType = useMemo(() => new Map(items.map((i) => [i.type, i])), [items]);
  const q = normalize(search.trim());

  const grouped = useMemo(
    () =>
      CATEGORIES.map((cat) => ({
        ...cat,
        items: cat.types
          .map((t) => mapByType.get(t))
          .filter((i): i is NodeRegistryItem => Boolean(i))
          .filter(
            (i) =>
              !q ||
              normalize(NODE_ICON_META[i.type].name).includes(q) ||
              normalize(i.type).includes(q)
          ),
      })).filter((c) => c.items.length > 0),
    [mapByType, q]
  );

  return (
    <aside
      aria-label="Thư viện bước"
      className={`vdr-node-library flex min-h-0 flex-col overflow-hidden bg-white ${className}`}
    >
      <div className="border-b border-[#E7E9E1] px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h3 className="font-heading text-[13px] font-semibold text-[#20251D]">
              Thư viện bước
            </h3>
            <span className="vdr-tnum inline-flex h-5 min-w-[22px] items-center justify-center rounded-md bg-[#F0F2EA] px-1.5 text-[11px] font-medium text-[#596A40]">
              {items.length}
            </span>
          </div>
          {onCollapse ? (
            <button
              type="button"
              onClick={onCollapse}
              aria-label="Thu gọn thư viện bước"
              className="vdr-focus-ring rounded-md p-1 text-[#818779] transition-colors duration-fast hover:bg-[#F0F2EA] hover:text-[#20251D]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <div className="relative mt-2">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#818779]" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm bước..."
            aria-label="Tìm bước"
            className="h-8 w-full rounded-lg border border-[#E7E9E1] bg-white pl-8 pr-2.5 text-[12px] text-[#20251D] placeholder:text-[#818779] transition-colors duration-fast focus:border-[#596A40] focus:outline-none"
          />
        </div>
      </div>

      <div className="flex-1 space-y-3.5 overflow-y-auto px-3 py-3">
        {grouped.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#E7E9E1] px-3 py-6 text-center text-[12px] text-[#818779]">
            Không tìm thấy bước phù hợp.
          </div>
        ) : (
          grouped.map((cat) => {
            const isClosed = Boolean(collapsed[cat.id]) && !q;
            return (
              <div key={cat.id}>
                <button
                  type="button"
                  onClick={() => setCollapsed((p) => ({ ...p, [cat.id]: !p[cat.id] }))}
                  aria-expanded={!isClosed}
                  className="vdr-focus-ring mb-2 flex w-full items-center justify-between gap-1 rounded text-left text-[10.5px] font-medium uppercase tracking-[0.04em] text-[#818779] transition-colors duration-fast hover:text-[#20251D]"
                >
                  <span className="truncate">{cat.title}</span>
                  {isClosed ? (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                  )}
                </button>

                {!isClosed ? (
                  <div className="vdr-node-library-grid grid grid-cols-3 gap-x-2 gap-y-2.5">
                    {cat.items.map((item) => {
                      const meta = NODE_ICON_META[item.type];
                      const Icon = meta.icon;
                      const isDragging = draggingType === item.type;
                      return (
                        <button
                          key={item.type}
                          type="button"
                          draggable
                          title={meta.name}
                          aria-label={`${meta.name} — kéo vào sơ đồ hoặc nhấn để thêm`}
                          onClick={() => onAddStep(item)}
                          onDragStart={(e) => {
                            setDraggingType(item.type);
                            e.dataTransfer.setData(NODE_DRAG_MIME, item.type);
                            e.dataTransfer.effectAllowed = 'copyMove';
                          }}
                          onDragEnd={() => setDraggingType(null)}
                          className={`vdr-focus-ring group flex flex-col items-center rounded-lg p-1 text-center transition-all duration-normal ease-vdr ${
                            isDragging
                              ? 'cursor-grabbing opacity-60'
                              : 'cursor-grab active:cursor-grabbing'
                          }`}
                        >
                          <span
                            className={`flex h-[52px] w-[52px] items-center justify-center rounded-[14px] border transition-colors duration-fast ease-vdr ${
                              isDragging
                                ? 'border-[#65734B] bg-[#E5EBD9]'
                                : 'border-[#E7E9E1] bg-[#F5F6F2] group-hover:border-[#A6AD87] group-hover:bg-[#EEF2E6]'
                            }`}
                          >
                            <Icon
                              strokeWidth={1.75}
                              className={`h-[22px] w-[22px] transition-colors duration-normal ${
                                isDragging
                                  ? 'text-[#3F4D2B]'
                                  : 'text-[#596A40] group-hover:text-[#3F4D2B]'
                              }`}
                            />
                          </span>
                          <span className="mt-1.5 line-clamp-2 w-full text-center text-[11px] font-medium leading-[1.3] text-[#20251D]">
                            {meta.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
