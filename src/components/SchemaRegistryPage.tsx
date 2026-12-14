import React, { useMemo, useState } from 'react';
import { ArrowLeft, GitFork, Search } from 'lucide-react';
import type { PipelineGraph } from '../types/pipeline';
import { NodeIcon } from './NodeIcon';

interface SchemaRegistryPageProps {
  graph: PipelineGraph;
  onSelectNodeInStudio: (nodeId: string) => void;
  onBackToStudio: () => void;
}

export const SchemaRegistryPage: React.FC<SchemaRegistryPageProps> = ({
  graph,
  onSelectNodeInStudio,
  onBackToStudio,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const contractNodes = useMemo(
    () => graph.nodes.filter((n) => n.schema && n.schema.length > 0),
    [graph.nodes]
  );

  const defaultSchemaNode = useMemo(
    () =>
      contractNodes.find((n) => n.kind === 'schema-validator') ??
      contractNodes[0] ??
      null,
    [contractNodes]
  );

  const [selectedSchemaNodeId, setSelectedSchemaNodeId] = useState<string>('');
  const activeSchemaNode =
    contractNodes.find((n) => n.id === selectedSchemaNodeId) ?? defaultSchemaNode;

  const filteredFields = useMemo(() => {
    if (!activeSchemaNode) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeSchemaNode.schema;
    return activeSchemaNode.schema.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.type.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q)
    );
  }, [activeSchemaNode, searchQuery]);

  const totalFields = useMemo(
    () => contractNodes.reduce((sum, n) => sum + n.schema.length, 0),
    [contractNodes]
  );

  return (
    <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#FAFAFA]">
      {/* Page Header */}
      <div className="shrink-0 border-b border-[#E0E0E0] bg-white px-6 py-4">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-[18px] font-semibold tracking-tight text-[#1F1F1F]">
              Schema Registry
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[#5C5C5C]">
              <span>
                Pipeline:{' '}
                <strong className="font-semibold text-[#1F1F1F]">{graph.name}</strong>
              </span>
              <span className="text-[#CBC6DA]">·</span>
              <span>{graph.environment}</span>
              <span className="text-[#CBC6DA]">·</span>
              <span>
                <strong className="font-semibold text-[#1F1F1F] tabular-nums">
                  {contractNodes.length}
                </strong>{' '}
                node contracts
              </span>
              <span className="text-[#CBC6DA]">·</span>
              <span>
                <strong className="font-semibold text-[#1F1F1F] tabular-nums">
                  {totalFields}
                </strong>{' '}
                schema fields
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToStudio}
            className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#D8D4E4] bg-white px-3 text-[12px] font-medium text-[#242424] transition-colors hover:bg-[#F5F3FA] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft size={13} />
            <span>Back to Studio</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto grid max-w-[1320px] grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Contracts List */}
          <div className="space-y-2 lg:col-span-4">
            <div className="text-[11px] font-semibold tracking-wider text-[#66617B]">
              PIPELINE NODE CONTRACTS
            </div>

            {contractNodes.length === 0 ? (
              <div className="rounded-[6px] border border-[#DCD9E6] bg-white p-6 text-center text-[12px] text-[#5C5C5C]">
                No schema contracts defined on the active pipeline.
              </div>
            ) : (
              <div className="space-y-2">
                {contractNodes.map((node) => {
                  const selected = activeSchemaNode?.id === node.id;
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => setSelectedSchemaNodeId(node.id)}
                      className={`flex w-full items-start gap-3 rounded-[6px] border p-3 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#6B4CE6] bg-[#FAF9FE]'
                          : 'border-[#DCD9E6] bg-white hover:border-[#C2B7E8]'
                      }`}
                    >
                      <NodeIcon kind={node.kind} size={15} variant="tile" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-semibold text-[#1F1F1F]">
                          {node.title}
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[11px] text-[#4A2FC5]">
                          {node.config.schemaSubject || node.subtitle}
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-[11px] text-[#66617B]">
                          <span className="tabular-nums">{node.schema.length} fields</span>
                          <span className="text-[#CBC6DA]">·</span>
                          <span className="truncate">{node.badgeText}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Active Schema Fields Table */}
          <div className="lg:col-span-8">
            {activeSchemaNode ? (
              <div className="overflow-hidden rounded-[6px] border border-[#DCD9E6] bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E2EE] bg-[#FAF9FE] px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <GitFork size={15} className="text-[#6B4CE6]" />
                    <div>
                      <div className="text-[13.5px] font-semibold text-[#1F1F1F]">
                        {activeSchemaNode.title}
                      </div>
                      <div className="font-mono text-[11px] text-[#5C5C5C]">
                        {activeSchemaNode.config.schemaSubject || activeSchemaNode.subtitle} ·{' '}
                        {activeSchemaNode.config.windowRule || 'Avro / Arrow Contract'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative w-48">
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search fields..."
                        aria-label="Search schema fields"
                        className="h-7 w-full rounded-[4px] border border-[#D8D4E4] bg-white pr-7 pl-2.5 text-[11.5px] text-[#1F1F1F] focus:border-[#6B4CE6] focus:outline-none"
                      />
                      <Search
                        size={12}
                        className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[#767676]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectNodeInStudio(activeSchemaNode.id)}
                      className="h-7 rounded-[4px] border border-[#D4D0E0] bg-white px-2.5 text-[11.5px] font-medium text-[#4A2FC5] hover:border-[#6B4CE6] hover:bg-[#F5F3FA] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Edit in Studio
                    </button>
                  </div>
                </div>

                <table className="w-full text-left text-[12px]">
                  <thead className="border-b border-[#E5E2EE] bg-white text-[11px] font-semibold text-[#5C5C5C]">
                    <tr>
                      <th className="px-4 py-2.5">Field</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5">Required</th>
                      <th className="px-4 py-2.5">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1EFF6]">
                    {filteredFields.map((f) => (
                      <tr key={f.name} className="hover:bg-[#FAF9FE]">
                        <td className="px-4 py-2.5 font-mono font-medium text-[#1F1F1F]">
                          {f.name}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[#6B4CE6]">{f.type}</td>
                        <td className="px-4 py-2.5">
                          <span
                            className={
                              f.nullable
                                ? 'text-[#66617B]'
                                : 'font-semibold text-[#15803D]'
                            }
                          >
                            {f.nullable ? 'Nullable' : 'Required'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-[#5C5C5C]">{f.description}</td>
                      </tr>
                    ))}
                    {filteredFields.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-[#66617B]">
                          No fields match “{searchQuery}”.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-[6px] border border-[#DCD9E6] bg-white p-10 text-center text-[12.5px] text-[#5C5C5C]">
                Select a pipeline node with a schema contract to inspect its fields.
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
};
