import React from 'react';
import {
  ArrowRight,
  Bell,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  GitBranch,
  Hourglass,
  PlayCircle,
  PlugZap,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { humanizeStepType, type StepVisualMeta } from '../../lib/humanize';

export interface VisualStepNode {
  id?: string;
  type?: string;
  node_type?: string;
  name?: string;
  label?: string;
}

const CATEGORY_STYLES: Record<
  StepVisualMeta['category'],
  { bg: string; border: string; iconBg: string; text: string }
> = {
  start: {
    bg: 'bg-[#F4F7EE]',
    border: 'border-[#CED9B8]',
    iconBg: 'bg-[#E3ECD2] text-[#4C5C32]',
    text: 'text-[#20251D]',
  },
  ai: {
    bg: 'bg-[#F5F2FC]',
    border: 'border-[#DCD3F2]',
    iconBg: 'bg-[#EAE3FA] text-[#664FA6]',
    text: 'text-[#20251D]',
  },
  approval: {
    bg: 'bg-[#FCF6E8]',
    border: 'border-[#EED7A1]',
    iconBg: 'bg-[#F8EAC7] text-[#9A631A]',
    text: 'text-[#20251D]',
  },
  human: {
    bg: 'bg-[#EFF5FA]',
    border: 'border-[#C8DCF0]',
    iconBg: 'bg-[#DFECF8] text-[#35639B]',
    text: 'text-[#20251D]',
  },
  integration: {
    bg: 'bg-[#EEF7F4]',
    border: 'border-[#BCE0D3]',
    iconBg: 'bg-[#D7F0E7] text-[#28785D]',
    text: 'text-[#20251D]',
  },
  verify: {
    bg: 'bg-[#EEF7F4]',
    border: 'border-[#BCE0D3]',
    iconBg: 'bg-[#D7F0E7] text-[#28785D]',
    text: 'text-[#20251D]',
  },
  end: {
    bg: 'bg-[#F6F6F2]',
    border: 'border-[#DCDFD3]',
    iconBg: 'bg-[#E9ECE2] text-[#4C5C32]',
    text: 'text-[#20251D]',
  },
};

function renderStepIcon(rawType: string): React.ReactNode {
  const key = rawType.toUpperCase();
  if (key === 'TRIGGER') return <PlayCircle className="h-4 w-4" />;
  if (key === 'CLASSIFY' || key === 'AI_ANALYSIS' || key === 'AGENT_TASK')
    return <Sparkles className="h-4 w-4" />;
  if (key === 'CONDITION') return <GitBranch className="h-4 w-4" />;
  if (key === 'APPROVAL') return <ShieldCheck className="h-4 w-4" />;
  if (key === 'HUMAN_TASK') return <UserCheck className="h-4 w-4" />;
  if (key === 'CONNECTOR_ACTION') return <PlugZap className="h-4 w-4" />;
  if (key === 'NOTIFICATION') return <Bell className="h-4 w-4" />;
  if (key === 'WAIT_EVENT') return <Hourglass className="h-4 w-4" />;
  if (key === 'VERIFICATION') return <ClipboardCheck className="h-4 w-4" />;
  if (key === 'END') return <CheckCircle2 className="h-4 w-4" />;
  return <Bot className="h-4 w-4" />;
}

/**
 * Sơ đồ trực quan hóa chuỗi các bước trong quy trình tự động hóa (ngôn ngữ nghiệp vụ tự nhiên).
 */
export const VisualPipelineCanvas: React.FC<{
  nodes: VisualStepNode[];
  compact?: boolean;
  activeStepIndex?: number;
}> = ({ nodes, compact = false, activeStepIndex }) => {
  if (!nodes || nodes.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {nodes.map((node, idx) => {
        const rawType = String(node.type || node.node_type || 'STEP');
        const meta = humanizeStepType(rawType);
        const style = CATEGORY_STYLES[meta.category];
        const customName =
          node.name && !/^[A-Z0-9_]+$/.test(node.name.trim()) ? node.name.trim() : meta.label;
        const isActive = activeStepIndex !== undefined && idx === activeStepIndex;
        const isDone = activeStepIndex !== undefined && idx < activeStepIndex;

        return (
          <React.Fragment key={node.id || `${rawType}-${idx}`}>
            <div
              title={meta.description}
              className={`group relative flex items-center gap-2.5 rounded-xl border transition-all ${
                style.bg
              } ${style.border} ${
                compact ? 'px-3 py-2' : 'min-w-[165px] max-w-[220px] px-3.5 py-2.5'
              } ${isActive ? 'ring-2 ring-[#65734B]/40' : ''}`}
            >
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${style.iconBg}`}
              >
                {renderStepIcon(rawType)}
              </div>
              <div className="min-w-0">
                <p className={`truncate text-[12.5px] font-semibold ${style.text}`}>
                  {customName}
                </p>
                {!compact ? (
                  <p className="line-clamp-1 text-[11px] text-[#666C5F]">{meta.label}</p>
                ) : null}
              </div>
              {isDone ? (
                <CheckCircle2 className="ml-auto h-3.5 w-3.5 shrink-0 text-[#28785D]" />
              ) : null}
            </div>

            {idx < nodes.length - 1 ? (
              <ArrowRight className="h-4 w-4 shrink-0 text-[#9CA393]" aria-hidden="true" />
            ) : null}
          </React.Fragment>
        );
      })}
    </div>
  );
};

const STAGES = [
  'Tiếp nhận yêu cầu',
  'AI phân tích & phân loại',
  'Dựng quy trình tự động',
  'Thực thi & kiểm chứng',
];

/**
 * Thanh tiến trình 4 chặng trực quan cho quá trình tự động hóa bằng AI.
 */
export const AiProgressStepper: React.FC<{ currentStage: 1 | 2 | 3 | 4 }> = ({
  currentStage,
}) => {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {STAGES.map((label, idx) => {
        const stepNum = idx + 1;
        const isDone = stepNum < currentStage;
        const isCurrent = stepNum === currentStage;
        return (
          <div
            key={label}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[12px] transition-colors ${
              isCurrent
                ? 'border-[#65734B] bg-[#F2F5EC] font-semibold text-[#20251D]'
                : isDone
                ? 'border-[#BCE0D3] bg-[#EEF7F4] font-medium text-[#28785D]'
                : 'border-[#E7E9E1] bg-[#FAFAF7] text-[#818779]'
            }`}
          >
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                isCurrent
                  ? 'bg-[#65734B] text-white'
                  : isDone
                  ? 'bg-[#28785D] text-white'
                  : 'bg-[#E7E9E1] text-[#5F655A]'
              }`}
            >
              {isDone ? '✓' : stepNum}
            </span>
            <span className="truncate">{label}</span>
          </div>
        );
      })}
    </div>
  );
};
