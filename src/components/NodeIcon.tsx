import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRightLeft,
  Boxes,
  Braces,
  Clock,
  Code2,
  EyeOff,
  Filter,
  Fingerprint,
  Gauge,
  Globe,
  Layers,
  Radio,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Timer,
} from 'lucide-react';
import type { NodeKind, StackTechnology } from '../types/pipeline';

interface NodeIconProps {
  kind: NodeKind;
  size?: number;
  variant?: 'tile' | 'plain';
}

export const KafkaLogoSvg: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <line x1="8.2" y1="6.4" x2="8.2" y2="17.6" stroke="#18181B" strokeWidth="2.1" strokeLinecap="round" />
    <line x1="10.2" y1="10.8" x2="15.4" y2="7.5" stroke="#18181B" strokeWidth="1.9" strokeLinecap="round" />
    <line x1="10.2" y1="13.2" x2="15.4" y2="16.5" stroke="#18181B" strokeWidth="1.9" strokeLinecap="round" />
    <circle cx="8.2" cy="4.4" r="2.1" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.9" />
    <circle cx="8.2" cy="19.6" r="2.1" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.9" />
    <circle cx="8.2" cy="12" r="2.5" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
    <circle cx="17.3" cy="6.4" r="2.2" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.9" />
    <circle cx="17.3" cy="17.6" r="2.2" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.9" />
    <circle cx="17.3" cy="12" r="1.7" fill="#7C3AED" />
    <line x1="10.7" y1="12" x2="15.6" y2="12" stroke="#7C3AED" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const RabbitMqLogoSvg: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M4.5 3.5C4.5 2.95 4.95 2.5 5.5 2.5H7.2C7.75 2.5 8.2 2.95 8.2 3.5V9.5H10.6V3.5C10.6 2.95 11.05 2.5 11.6 2.5H13.3C13.85 2.5 14.3 2.95 14.3 3.5V9.5H18.5C19.88 9.5 21 10.62 21 12V19.2C21 20.47 19.97 21.5 18.7 21.5H5.8C4.53 21.5 3.5 20.47 3.5 19.2V12C3.5 11.73 3.55 11.46 3.65 11.21L4.5 9.5V3.5Z"
      fill="#FF6600"
    />
    <rect x="13.8" y="13.8" width="3.3" height="3.3" rx="0.7" fill="#FFFFFF" />
  </svg>
);

export const SparkLogoSvg: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M14.03 3.85L14.91 9.56L20.38 11.41L15.22 14.01L15.15 19.79L11.08 15.69L5.57 17.40L8.21 12.27L4.88 7.55L10.58 8.48Z"
      stroke="#E25A1C"
      strokeWidth="2.7"
      strokeLinejoin="round"
      strokeLinecap="round"
      fill="none"
    />
  </svg>
);

export const PostgresLogoSvg: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M16.8 4.4C14.9 3.1 12.2 3.3 10.6 4.7C9.1 3.7 6.8 3.9 5.3 5.2C3.4 6.9 3.1 10.1 4.4 13.1C5.4 15.4 7.2 16.9 8.8 17.3L8.6 19.6C8.5 20.5 9.2 21.2 10.1 21.2C11.1 21.2 11.8 20.4 11.9 19.3L12.2 16.2C12.7 16.2 13.2 16.1 13.7 15.9L13.9 19.1C14 20.3 14.9 21.1 16 21C17.2 20.9 18 19.9 17.8 18.7L17.3 15.7C19.3 14.3 20.6 11.7 20.4 8.9C20.3 6.9 18.9 5.3 16.8 4.4Z"
      fill="#336791"
    />
    <path
      d="M11.6 14.2C11.8 16.5 11.6 18.6 10.4 19.7"
      stroke="#FFFFFF"
      strokeWidth="1.35"
      strokeLinecap="round"
    />
    <path
      d="M6.4 8.1C5.8 9.9 6.2 12.1 7.6 13.6"
      stroke="#FFFFFF"
      strokeWidth="1.25"
      strokeLinecap="round"
      opacity="0.85"
    />
    <circle cx="14.7" cy="9.2" r="1.05" fill="#FFFFFF" />
    <path
      d="M15.8 12.2C16.7 12.2 17.5 11.6 17.8 10.8"
      stroke="#FFFFFF"
      strokeWidth="1.3"
      strokeLinecap="round"
    />
  </svg>
);

export const ElasticsearchLogoSvg: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M5.2 9.4C6.4 5.7 9.9 3.2 13.9 3.5C15.9 3.7 17.6 4.5 18.9 5.8L15.6 9.4H5.2Z"
      fill="#FEC514"
    />
    <path
      d="M18.9 18.2C17.6 19.5 15.9 20.3 13.9 20.5C9.9 20.8 6.4 18.3 5.2 14.6H15.6L18.9 18.2Z"
      fill="#00BFB3"
    />
    <rect x="3.5" y="10.2" width="13.2" height="3.6" rx="1.8" fill="#0077CC" />
    <circle cx="18.6" cy="12" r="2.1" fill="#F04E98" />
  </svg>
);

export const TechProductLogo: React.FC<{ technology: StackTechnology; size?: number }> = ({
  technology,
  size = 18,
}) => {
  switch (technology) {
    case 'kafka':
      return <KafkaLogoSvg size={size} />;
    case 'rabbitmq':
      return <RabbitMqLogoSvg size={size} />;
    case 'spark':
      return <SparkLogoSvg size={size} />;
    case 'postgresql':
      return <PostgresLogoSvg size={size} />;
    case 'elasticsearch':
      return <ElasticsearchLogoSvg size={size} />;
  }
};

export const NodeIcon: React.FC<NodeIconProps> = ({
  kind,
  size = 16,
  variant = 'plain',
}) => {
  const brandLogoSize = variant === 'tile' ? Math.max(18, size + 3) : Math.max(16, size + 1);

  const getProductBrandIcon = (): React.ReactNode | null => {
    switch (kind) {
      case 'kafka-consumer':
      case 'kafka-producer':
      case 'kafka-connect-cdc':
        return <KafkaLogoSvg size={brandLogoSize} />;
      case 'rabbitmq-ingest':
      case 'rabbitmq-publish':
      case 'rabbitmq-dlx-router':
        return <RabbitMqLogoSvg size={brandLogoSize} />;
      case 'spark-streaming':
      case 'pyspark-sql':
      case 'spark-ml-scoring':
      case 'spark-dedup':
        return <SparkLogoSvg size={brandLogoSize} />;
      case 'postgres-upsert':
      case 'postgres-cdc':
      case 'postgres-lookup':
        return <PostgresLogoSvg size={brandLogoSize} />;
      case 'elasticsearch-bulk':
      case 'elasticsearch-percolator':
        return <ElasticsearchLogoSvg size={brandLogoSize} />;
      default:
        return null;
    }
  };

  const brandIcon = getProductBrandIcon();
  if (brandIcon) {
    if (variant === 'tile') {
      return (
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[#E2DFEC] bg-white shadow-2xs">
          {brandIcon}
        </div>
      );
    }
    return (
      <span className="inline-flex shrink-0 items-center justify-center">
        {brandIcon}
      </span>
    );
  }

  const getIconConfig = (): {
    icon: React.ReactNode;
    tileBg: string;
    tileText: string;
    plainColor: string;
  } => {
    switch (kind) {
      case 'stream-router':
        return {
          icon: <ArrowLeftRight size={size} strokeWidth={2} />,
          tileBg: 'bg-[#5B46E0]',
          tileText: 'text-white',
          plainColor: 'text-[#5B46E0]',
        };
      case 'schema-validator':
        return {
          icon: <ShieldCheck size={size} strokeWidth={2} />,
          tileBg: 'bg-[#0D9488]',
          tileText: 'text-white',
          plainColor: 'text-[#0D9488]',
        };
      case 'window-watermark':
        return {
          icon: <Clock size={size} strokeWidth={2} />,
          tileBg: 'bg-[#4F46E5]',
          tileText: 'text-white',
          plainColor: 'text-[#4F46E5]',
        };
      case 'dlq':
        return {
          icon: <AlertTriangle size={size} strokeWidth={2} />,
          tileBg: 'bg-[#DC2626]',
          tileText: 'text-white',
          plainColor: 'text-[#DC2626]',
        };
      case 'live-tap':
        return {
          icon: <Radio size={size} strokeWidth={2} />,
          tileBg: 'bg-[#6B4CE6]',
          tileText: 'text-white',
          plainColor: 'text-[#6B4CE6]',
        };
      case 'config-source':
        return {
          icon: <SlidersHorizontal size={size} strokeWidth={2} />,
          tileBg: 'bg-[#D97706]',
          tileText: 'text-white',
          plainColor: 'text-[#D97706]',
        };
      case 'stream-filter':
        return {
          icon: <Filter size={size} strokeWidth={2} />,
          tileBg: 'bg-[#7C3AED]',
          tileText: 'text-white',
          plainColor: 'text-[#7C3AED]',
        };
      case 'pii-masker':
        return {
          icon: <EyeOff size={size} strokeWidth={2} />,
          tileBg: 'bg-[#0F766E]',
          tileText: 'text-white',
          plainColor: 'text-[#0F766E]',
        };
      case 'latency-slo-probe':
        return {
          icon: <Gauge size={size} strokeWidth={2} />,
          tileBg: 'bg-[#2563EB]',
          tileText: 'text-white',
          plainColor: 'text-[#2563EB]',
        };
      case 'custom-function':
        return {
          icon: <Code2 size={size} strokeWidth={2.1} />,
          tileBg: 'bg-[#D97706]',
          tileText: 'text-white',
          plainColor: 'text-[#D97706]',
        };
      case 'backpressure-buffer':
        return {
          icon: <Layers size={size} strokeWidth={2} />,
          tileBg: 'bg-[#6B4CE6]',
          tileText: 'text-white',
          plainColor: 'text-[#6B4CE6]',
        };
      case 'rate-limiter':
        return {
          icon: <Timer size={size} strokeWidth={2} />,
          tileBg: 'bg-[#4F46E5]',
          tileText: 'text-white',
          plainColor: 'text-[#4F46E5]',
        };
      case 'micro-batch-coalescer':
        return {
          icon: <Boxes size={size} strokeWidth={2} />,
          tileBg: 'bg-[#2563EB]',
          tileText: 'text-white',
          plainColor: 'text-[#2563EB]',
        };
      case 'circuit-breaker':
        return {
          icon: <ShieldAlert size={size} strokeWidth={2} />,
          tileBg: 'bg-[#E11D48]',
          tileText: 'text-white',
          plainColor: 'text-[#E11D48]',
        };
      case 'cdc-transform-mapper':
        return {
          icon: <ArrowRightLeft size={size} strokeWidth={2} />,
          tileBg: 'bg-[#0D9488]',
          tileText: 'text-white',
          plainColor: 'text-[#0D9488]',
        };
      case 'json-unnester':
        return {
          icon: <Braces size={size} strokeWidth={2} />,
          tileBg: 'bg-[#059669]',
          tileText: 'text-white',
          plainColor: 'text-[#059669]',
        };
      case 'idempotent-checkpoint':
        return {
          icon: <Fingerprint size={size} strokeWidth={2} />,
          tileBg: 'bg-[#4338CA]',
          tileText: 'text-white',
          plainColor: 'text-[#4338CA]',
        };
      case 'webhook-http-sink':
        return {
          icon: <Globe size={size} strokeWidth={2} />,
          tileBg: 'bg-[#0284C7]',
          tileText: 'text-white',
          plainColor: 'text-[#0284C7]',
        };
      default:
        return {
          icon: <Activity size={size} strokeWidth={2} />,
          tileBg: 'bg-[#6B4CE6]',
          tileText: 'text-white',
          plainColor: 'text-[#6B4CE6]',
        };
    }
  };

  const { icon, tileBg, tileText, plainColor } = getIconConfig();

  if (variant === 'tile') {
    return (
      <div
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] ${tileBg} ${tileText} shadow-xs`}
      >
        {icon}
      </div>
    );
  }

  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${plainColor}`}>
      {kind === 'live-tap' ? <Search size={size} strokeWidth={2} /> : icon}
    </span>
  );
};
