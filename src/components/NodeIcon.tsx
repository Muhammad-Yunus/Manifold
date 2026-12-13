import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Clock,
  Database,
  FileCode2,
  GitBranch,
  Layers,
  Radio,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { NodeKind } from '../types/pipeline';

interface NodeIconProps {
  kind: NodeKind;
  size?: number;
  variant?: 'tile' | 'plain';
}

export const NodeIcon: React.FC<NodeIconProps> = ({
  kind,
  size = 16,
  variant = 'plain',
}) => {
  const getIconConfig = (): {
    icon: React.ReactNode;
    tileBg: string;
    tileText: string;
  } => {
    switch (kind) {
      case 'kafka-consumer':
      case 'kafka-producer':
        return {
          icon: <GitBranch size={size} strokeWidth={2} />,
          tileBg: 'bg-[#7C3AED]',
          tileText: 'text-white',
        };
      case 'rabbitmq-ingest':
      case 'rabbitmq-publish':
        return {
          icon: <Send size={size} strokeWidth={2} />,
          tileBg: 'bg-[#EA580C]',
          tileText: 'text-white',
        };
      case 'stream-router':
        return {
          icon: <ArrowLeftRight size={size} strokeWidth={2} />,
          tileBg: 'bg-[#5B46E0]',
          tileText: 'text-white',
        };
      case 'schema-validator':
        return {
          icon: <ShieldCheck size={size} strokeWidth={2} />,
          tileBg: 'bg-[#0D9488]',
          tileText: 'text-white',
        };
      case 'spark-streaming':
        return {
          icon: <Sparkles size={size} strokeWidth={2} />,
          tileBg: 'bg-[#6B4CE6]',
          tileText: 'text-white',
        };
      case 'window-watermark':
        return {
          icon: <Clock size={size} strokeWidth={2} />,
          tileBg: 'bg-[#4F46E5]',
          tileText: 'text-white',
        };
      case 'pyspark-sql':
        return {
          icon: <FileCode2 size={size} strokeWidth={2} />,
          tileBg: 'bg-[#7C3AED]',
          tileText: 'text-white',
        };
      case 'postgres-upsert':
      case 'postgres-cdc':
        return {
          icon: <Database size={size} strokeWidth={2} />,
          tileBg: 'bg-[#2563EB]',
          tileText: 'text-white',
        };
      case 'elasticsearch-bulk':
        return {
          icon: <Layers size={size} strokeWidth={2} />,
          tileBg: 'bg-[#0891B2]',
          tileText: 'text-white',
        };
      case 'dlq':
        return {
          icon: <AlertTriangle size={size} strokeWidth={2} />,
          tileBg: 'bg-[#DC2626]',
          tileText: 'text-white',
        };
      case 'live-tap':
        return {
          icon: <Radio size={size} strokeWidth={2} />,
          tileBg: 'bg-[#6B4CE6]',
          tileText: 'text-white',
        };
      default:
        return {
          icon: <Activity size={size} strokeWidth={2} />,
          tileBg: 'bg-[#6B4CE6]',
          tileText: 'text-white',
        };
    }
  };

  const { icon, tileBg, tileText } = getIconConfig();

  if (variant === 'tile') {
    return (
      <div
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] ${tileBg} ${tileText} shadow-xs`}
      >
        {icon}
      </div>
    );
  }

  const plainColorMap: Record<NodeKind, string> = {
    'kafka-consumer': 'text-[#7C3AED]',
    'kafka-producer': 'text-[#7C3AED]',
    'rabbitmq-ingest': 'text-[#EA580C]',
    'rabbitmq-publish': 'text-[#EA580C]',
    'stream-router': 'text-[#5B46E0]',
    'schema-validator': 'text-[#0D9488]',
    'spark-streaming': 'text-[#D97706]',
    'window-watermark': 'text-[#4F46E5]',
    'pyspark-sql': 'text-[#7C3AED]',
    'postgres-upsert': 'text-[#2563EB]',
    'postgres-cdc': 'text-[#2563EB]',
    'elasticsearch-bulk': 'text-[#0891B2]',
    dlq: 'text-[#DC2626]',
    'live-tap': 'text-[#6B4CE6]',
  };

  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${plainColorMap[kind] ?? 'text-[#6B4CE6]'}`}>
      {kind === 'live-tap' ? <Search size={size} strokeWidth={2} /> : icon}
    </span>
  );
};
