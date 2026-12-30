import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Minus,
  X,
} from 'lucide-react';
import {
  AwsAccessMode,
  CloudFormationBundle,
  fetchCloudFormationTemplate,
  verifyAwsRoleArn,
} from '../lib/awsApi';
import type { AccountProfile, AwsRegion } from '../types/canvas';

interface AwsConnectModalProps {
  isOpen: boolean;
  region: AwsRegion;
  accountProfile: AccountProfile;
  existingRoleArn?: string;
  existingExternalId?: string;
  showTechDetails: boolean;
  onSaveConnection: (payload: {
    accountProfile: AccountProfile;
    label: string;
    roleArn: string;
    externalId: string;
    region: AwsRegion;
  }) => Promise<void>;
  onOpenExportDrawer?: () => void;
  onClose: () => void;
}

const READ_ONLY_CAN_DO = [
  'Read AWS monthly spend and cost forecasts (Cost Explorer)',
  'Inspect S3 bucket public-access blocks and CORS rules',
  'Check live status of App Runner services and ECR repos',
];

const DEPLOY_CAN_DO = [
  'All Read-Only Audit checks (spend, S3 posture, live status)',
  'Launch and update Docker App Boxes via ECR + App Runner',
  'Pause and resume idle services (App Runner & Lambda concurrency)',
];

const NEVER_ALLOWED = [
  'Never asks for AWS passwords or long-lived Access Keys',
  'Cannot delete S3 buckets, databases, or your AWS account',
  'Cannot read rows inside PostgreSQL or DynamoDB tables',
  'Cannot create IAM admins or modify AWS billing settings',
];

export function AwsConnectModal({
  isOpen,
  region,
  accountProfile,
  existingRoleArn,
  existingExternalId,
  showTechDetails,
  onSaveConnection,
  onOpenExportDrawer,
  onClose,
}: AwsConnectModalProps) {
  const [accessMode, setAccessMode] = useState<AwsAccessMode>(() =>
    existingRoleArn && !existingRoleArn.includes('ReadOnly') ? 'deploy' : 'read-only'
  );
  const [bundle, setBundle] = useState<CloudFormationBundle | null>(null);
  const [roleArn, setRoleArn] = useState(existingRoleArn || '');
  const [label, setLabel] = useState(
    accountProfile === 'prod-aws'
      ? 'Production Cloud'
      : accountProfile === 'staging-aws'
        ? 'Staging Cloud'
        : 'Personal Cloud'
  );
  const [showYaml, setShowYaml] = useState(showTechDetails);
  const [copiedKey, setCopiedKey] = useState<'yaml' | 'ext' | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; message: string } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setBundle(null);
      return;
    }
    setFeedback(null);
    setRoleArn(existingRoleArn || '');
    setShowYaml(showTechDetails);
    setAccessMode(
      existingRoleArn && !existingRoleArn.includes('ReadOnly') ? 'deploy' : 'read-only'
    );
  }, [isOpen, existingRoleArn, showTechDetails]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const pinnedExtId = existingExternalId || undefined;
    fetchCloudFormationTemplate(region, pinnedExtId, accessMode).then((res) => {
      if (active && res) setBundle(res);
    });
    return () => {
      active = false;
    };
  }, [isOpen, region, existingExternalId, accessMode]);

  if (!isOpen) return null;

  const handleCopy = (text: string, which: 'yaml' | 'ext') => {
    navigator.clipboard.writeText(text);
    setCopiedKey(which);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleDownloadYaml = () => {
    if (!bundle) return;
    const blob = new Blob([bundle.yamlTemplate], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      accessMode === 'read-only'
        ? `myclearcloud-readonly-role-${region}.yaml`
        : `myclearcloud-deploy-role-${region}.yaml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleVerifyAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bundle) return;
    setVerifying(true);
    setFeedback(null);

    const res = await verifyAwsRoleArn(roleArn.trim(), bundle.externalId, region);
    if (!res.verified) {
      setVerifying(false);
      setFeedback({ type: 'err', message: res.message });
      return;
    }

    try {
      await onSaveConnection({
        accountProfile,
        label: label.trim() || 'Cloud Account',
        roleArn: roleArn.trim(),
        externalId: bundle.externalId,
        region,
      });
      setFeedback({ type: 'ok', message: res.message });
    } catch (err) {
      setFeedback({
        type: 'err',
        message: err instanceof Error ? err.message : 'Failed to save cloud account connection.',
      });
    } finally {
      setVerifying(false);
    }
  };

  const allowedList = accessMode === 'read-only' ? READ_ONLY_CAN_DO : DEPLOY_CAN_DO;
  const stackName =
    bundle?.stackName ||
    (accessMode === 'read-only' ? 'MyClearCloud-ReadOnly-Access' : 'MyClearCloud-Scoped-Deploy');

  return (
    <div
      className="fixed inset-x-0 top-14 bottom-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs sm:top-16 sm:p-6"
      onClick={onClose}
    >
      <form
        onSubmit={handleVerifyAndSave}
        className="flex max-h-full w-full max-w-[960px] flex-col overflow-hidden rounded-2xl border border-[#e4dac5] bg-[#fffdf8] shadow-2xl dark:border-[#26221e] dark:bg-[#0d0c0b]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clean Single-Row Header */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#e8dfd0] px-6 py-4 dark:border-[#221f1c]">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold tracking-tight text-stone-950 dark:text-stone-100">
              {showTechDetails ? 'Connect AWS via Cross-Account IAM Role' : 'Connect AWS Safely'}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-stone-500 dark:text-stone-400">
              <span>Zero passwords or permanent keys</span>
              <span aria-hidden="true">·</span>
              <span>1-hour temporary STS session</span>
              <span aria-hidden="true">·</span>
              <span>CloudTrail audited</span>
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {onOpenExportDrawer && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenExportDrawer();
                }}
                className="text-xs font-medium text-stone-600 underline-offset-4 transition-colors hover:text-stone-950 hover:underline whitespace-nowrap shrink-0 dark:text-stone-400 dark:hover:text-orange-300"
              >
                Download pack instead
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AWS connection dialog"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-[#f2ece0] hover:text-stone-950 dark:text-stone-400 dark:hover:bg-[#1a1714] dark:hover:text-stone-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Clean Single-Elevation 2-Column Architecture */}
        <div className="studio-scroll flex-1 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* LEFT RAIL: Access Scope & Permission Boundaries */}
            <div className="flex flex-col justify-between bg-[#faf5ea]/75 p-6 md:col-span-5 md:border-r md:border-[#e8dfd0] dark:bg-[#11100f] dark:md:border-[#221f1c]">
              <div className="space-y-6">
                {/* Interactive Segmented Scope Selector */}
                <div className="space-y-2.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                      Access scope
                    </span>
                    <span className="font-mono text-[11px] text-stone-500 tabular-nums dark:text-stone-400">
                      {region}
                    </span>
                  </div>

                  <div
                    role="tablist"
                    aria-label="AWS IAM Role Access Scope"
                    className="grid grid-cols-2 gap-1 rounded-xl bg-[#ede5d6] p-1 dark:bg-[#1a1715]"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={accessMode === 'read-only'}
                      onClick={() => setAccessMode('read-only')}
                      className={`h-9 rounded-lg px-3 text-xs font-semibold transition-all whitespace-nowrap ${
                        accessMode === 'read-only'
                          ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                          : 'text-stone-600 hover:text-stone-950 dark:text-stone-400 dark:hover:text-stone-200'
                      }`}
                    >
                      Read-Only Audit
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={accessMode === 'deploy'}
                      onClick={() => setAccessMode('deploy')}
                      className={`h-9 rounded-lg px-3 text-xs font-semibold transition-all whitespace-nowrap ${
                        accessMode === 'deploy'
                          ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                          : 'text-stone-600 hover:text-stone-950 dark:text-stone-400 dark:hover:text-stone-200'
                      }`}
                    >
                      Scoped Deploy
                    </button>
                  </div>

                  <p className="text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                    {accessMode === 'read-only'
                      ? 'Safest starting point. Reads AWS spend and S3 security posture without making changes.'
                      : 'Adds launching Docker App Boxes and pausing idle services. Zero delete or admin access.'}
                  </p>
                </div>

                {/* Permission Matrix — Unboxed, Separated by Hairlines */}
                <div className="space-y-5 border-t border-[#e8dfd0] pt-5 dark:border-[#221f1c]">
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
                      Allowed by this role
                    </p>
                    <ul className="space-y-2 text-xs leading-relaxed text-stone-700 dark:text-stone-300">
                      {allowedList.map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2.5 border-t border-[#e8dfd0] pt-4 dark:border-[#221f1c]">
                    <p className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                      Explicitly blocked
                    </p>
                    <ul className="space-y-2 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                      {NEVER_ALLOWED.map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Minus className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400 dark:text-stone-500" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {/* Clean Unboxed Revocation Meta */}
              <div className="mt-6 border-t border-[#e8dfd0] pt-4 text-[11px] leading-relaxed text-stone-500 dark:border-[#221f1c] dark:text-stone-400">
                Revoke access anytime by deleting{' '}
                <code className="font-mono text-stone-800 dark:text-stone-200">{stackName}</code> in
                AWS CloudFormation.
              </div>
            </div>

            {/* RIGHT COLUMN: Clean 2-Step Execution Flow */}
            <div className="flex flex-col justify-between p-6 md:col-span-7">
              <div className="space-y-6">
                {/* Step 01 */}
                <section className="space-y-3.5">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono text-xs font-semibold text-orange-600 tabular-nums dark:text-orange-400">
                      01
                    </span>
                    <h3 className="text-sm font-semibold text-stone-950 dark:text-stone-100">
                      {showTechDetails
                        ? `Deploy CloudFormation stack (${region})`
                        : 'Download permission file and approve in AWS'}
                    </h3>
                  </div>

                  <p className="text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                    Download the scoped IAM template, upload it in AWS CloudFormation, and click
                    Create Stack. AWS will output a Role ARN starting with{' '}
                    <code className="font-mono text-stone-800 dark:text-stone-200">
                      arn:aws:iam::
                    </code>
                    .
                  </p>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleDownloadYaml}
                      disabled={!bundle}
                      className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#d8ccb5] bg-[#fffdf8] px-4 text-xs font-semibold text-stone-900 transition-colors hover:border-orange-500 hover:text-orange-700 disabled:opacity-45 whitespace-nowrap shrink-0 dark:border-[#302a24] dark:bg-[#151311] dark:text-stone-100 dark:hover:border-orange-500 dark:hover:text-orange-300"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download YAML template</span>
                    </button>

                    {bundle && (
                      <a
                        href={bundle.consoleLaunchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-10 items-center gap-2 rounded-lg border border-orange-600/35 bg-orange-600/10 px-4 text-xs font-semibold text-orange-800 transition-colors hover:bg-orange-600/18 whitespace-nowrap shrink-0 dark:border-orange-500/40 dark:bg-orange-500/12 dark:text-orange-300 dark:hover:bg-orange-500/20"
                      >
                        <span>Open AWS CloudFormation</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>

                  {/* External ID + Inline YAML Disclosure (No heavy nested cards) */}
                  {bundle && (
                    <div className="space-y-2.5 pt-1">
                      <div className="flex items-center justify-between gap-3 border-y border-[#ebe2d2] py-2.5 dark:border-[#201d1a]">
                        <div className="min-w-0">
                          <span className="block text-[11px] text-stone-500 dark:text-stone-400">
                            {showTechDetails
                              ? 'External ID (sts:ExternalId condition)'
                              : 'Unique safety code (embedded in YAML)'}
                          </span>
                          <code className="block truncate font-mono text-xs text-stone-900 dark:text-stone-100">
                            {bundle.externalId}
                          </code>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(bundle.externalId, 'ext')}
                          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-stone-600 transition-colors hover:bg-[#f2ece0] hover:text-stone-950 whitespace-nowrap dark:text-stone-300 dark:hover:bg-[#1a1714] dark:hover:text-white"
                        >
                          {copiedKey === 'ext' ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{copiedKey === 'ext' ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>

                      <div>
                        <button
                          type="button"
                          onClick={() => setShowYaml((prev) => !prev)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 transition-colors hover:text-stone-950 dark:text-stone-400 dark:hover:text-orange-300"
                        >
                          {showYaml ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {showYaml
                              ? 'Hide CloudFormation YAML'
                              : 'Inspect exact CloudFormation YAML'}
                          </span>
                        </button>

                        {showYaml && (
                          <div className="relative mt-2.5">
                            <pre className="studio-scroll max-h-40 overflow-auto rounded-xl border border-[#2a2520] bg-[#0a0908] p-3.5 font-mono text-[11px] leading-relaxed text-stone-200">
                              {bundle.yamlTemplate}
                            </pre>
                            <button
                              type="button"
                              onClick={() => handleCopy(bundle.yamlTemplate, 'yaml')}
                              className="absolute top-2.5 right-2.5 inline-flex h-7 items-center gap-1 rounded-md border border-[#342e28] bg-[#161412] px-2.5 text-[11px] font-medium text-stone-200 hover:border-orange-500/60"
                            >
                              {copiedKey === 'yaml' ? (
                                <Check className="h-3 w-3 text-emerald-400" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>{copiedKey === 'yaml' ? 'Copied' : 'Copy YAML'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </section>

                {/* Step 02 */}
                <section className="space-y-4 border-t border-[#e8dfd0] pt-6 dark:border-[#221f1c]">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono text-xs font-semibold text-orange-600 tabular-nums dark:text-orange-400">
                      02
                    </span>
                    <h3 className="text-sm font-semibold text-stone-950 dark:text-stone-100">
                      {showTechDetails
                        ? 'Paste the ClearCloudRoleArn stack output'
                        : 'Paste your AWS Role ARN'}
                    </h3>
                  </div>

                  <div className="space-y-3.5">
                    <div>
                      <label
                        htmlFor="aws-role-arn-input"
                        className="block text-xs font-medium text-stone-700 dark:text-stone-300"
                      >
                        AWS IAM Role ARN
                      </label>
                      <input
                        id="aws-role-arn-input"
                        type="text"
                        required
                        value={roleArn}
                        onChange={(e) => setRoleArn(e.target.value)}
                        placeholder={`arn:aws:iam::123456789012:role/${
                          accessMode === 'read-only'
                            ? 'MyClearCloudReadOnlyRole'
                            : 'ClearCloudControlPlaneRole'
                        }`}
                        className="mt-1.5 h-10 w-full rounded-lg border border-[#d8ccb5] bg-[#faf5ea] px-3 font-mono text-xs text-stone-950 placeholder:text-stone-400 focus:border-orange-500 focus:bg-[#fffdf8] focus:outline-none dark:border-[#2e2822] dark:bg-[#141210] dark:text-stone-100 dark:placeholder:text-stone-500 dark:focus:border-orange-500 dark:focus:bg-[#181512]"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="aws-account-label-input"
                          className="block text-xs font-medium text-stone-700 dark:text-stone-300"
                        >
                          Account label
                        </label>
                        <input
                          id="aws-account-label-input"
                          type="text"
                          value={label}
                          onChange={(e) => setLabel(e.target.value)}
                          maxLength={80}
                          className="mt-1.5 h-10 w-full rounded-lg border border-[#d8ccb5] bg-[#faf5ea] px-3 text-xs text-stone-950 focus:border-orange-500 focus:bg-[#fffdf8] focus:outline-none dark:border-[#2e2822] dark:bg-[#141210] dark:text-stone-100 dark:focus:border-orange-500 dark:focus:bg-[#181512]"
                        />
                      </div>

                      <div>
                        <span className="block text-xs font-medium text-stone-700 dark:text-stone-300">
                          Workspace target
                        </span>
                        <div className="mt-1.5 flex h-10 items-center justify-between rounded-lg border border-[#ebe2d2] bg-[#faf5ea]/60 px-3 text-xs text-stone-600 dark:border-[#221f1c] dark:bg-[#12100e] dark:text-stone-400">
                          <span>
                            {accountProfile === 'prod-aws'
                              ? 'Production'
                              : accountProfile === 'staging-aws'
                                ? 'Staging'
                                : 'Practice'}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums">{region}</span>
                        </div>
                      </div>
                    </div>

                    {feedback && (
                      <p
                        role="status"
                        className={`text-xs font-medium ${
                          feedback.type === 'ok'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {feedback.message}
                      </p>
                    )}
                  </div>
                </section>
              </div>
            </div>
          </div>
        </div>

        {/* Minimal Pinned Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#e8dfd0] bg-[#faf5ea]/75 px-6 py-3.5 dark:border-[#221f1c] dark:bg-[#11100f]">
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Saved locally in your browser · AWS bills live resources directly to your AWS account
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 items-center rounded-lg px-4 text-xs font-medium text-stone-600 transition-colors hover:bg-[#ede5d6] hover:text-stone-950 whitespace-nowrap shrink-0 dark:text-stone-400 dark:hover:bg-[#1d1a17] dark:hover:text-stone-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={verifying || !roleArn.trim()}
              className="inline-flex h-10 items-center rounded-lg bg-orange-600 px-5 text-xs font-semibold text-white transition-colors hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
            >
              {verifying
                ? 'Verifying...'
                : accessMode === 'read-only'
                  ? 'Verify & Connect Read-Only'
                  : 'Verify & Connect Deploy'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
