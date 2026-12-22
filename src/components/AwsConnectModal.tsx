import { useEffect, useState } from 'react';
import {
  Ban,
  Box,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Lock,
  Rocket,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  AwsAccessMode,
  CloudFormationBundle,
  fetchCloudFormationTemplate,
  verifyAwsRoleArn,
} from '../lib/awsApi';
import type { AccountProfile, AwsRegion } from '../types/canvas';
import { LEGAL_POLICY_VERSION, LegalTab } from './LegalModal';
import { AwsTrustMiniDiagram } from './VisualDiagrams';

interface AwsConnectModalProps {
  isOpen: boolean;
  region: AwsRegion;
  accountProfile: AccountProfile;
  existingRoleArn?: string;
  existingExternalId?: string;
  isSignedIn: boolean;
  showTechDetails: boolean;
  legalAccepted: boolean;
  onLegalAcceptedChange: (accepted: boolean) => void;
  onOpenLegal: (tab: LegalTab, fromAwsConnect?: boolean) => void;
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
  'View your real AWS monthly spend & cost forecasts (Cost Explorer)',
  'Check S3 file buckets for public-exposure & CORS safety',
  'See live status of your App Runner services & ECR repos',
];

const DEPLOY_CAN_DO = [
  'Everything in Read-Only Audit (cost & S3 safety checks)',
  'Launch & update Docker App Boxes (ECR + AWS App Runner)',
  'Pause & wake idle services (App Runner & Lambda concurrency)',
];

const NEVER_ALLOWED = [
  'Never asks for your AWS password or permanent Access Keys',
  'Cannot delete S3 buckets, databases, or your AWS account',
  'Cannot read private rows inside your PostgreSQL or DynamoDB',
  'Cannot create IAM admin users or change billing/payment settings',
];

export function AwsConnectModal({
  isOpen,
  region,
  accountProfile,
  existingRoleArn,
  existingExternalId,
  isSignedIn,
  showTechDetails,
  legalAccepted,
  onLegalAcceptedChange,
  onOpenLegal,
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
    if (!legalAccepted) {
      setFeedback({
        type: 'err',
        message: 'Please read and accept the Privacy Policy and Terms of Service before connecting AWS.',
      });
      return;
    }
    setVerifying(true);
    setFeedback(null);

    const res = await verifyAwsRoleArn(roleArn.trim(), bundle.externalId, region, legalAccepted);
    if (!res.verified) {
      setVerifying(false);
      setFeedback({ type: 'err', message: res.message });
      return;
    }

    try {
      try {
        localStorage.setItem(
          'myclearcloud_legal_consent_v1',
          JSON.stringify({
            version: LEGAL_POLICY_VERSION,
            acceptedAt: new Date().toISOString(),
            accessMode,
          })
        );
      } catch {
        // Ignore storage quota errors
      }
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

  return (
    <div
      className="fixed inset-x-0 top-14 bottom-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs sm:top-16 sm:p-5"
      onClick={onClose}
    >
      <form
        onSubmit={handleVerifyAndSave}
        className="flex max-h-full w-full max-w-[1080px] flex-col overflow-hidden rounded-2xl border border-[#e6decb] bg-[#fffdf8] shadow-2xl dark:border-[#2a221b] dark:bg-[#0e0d0c] dark:shadow-[0_0_56px_rgba(249,115,22,0.2)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#e6decb] bg-[#fbf7ee]/90 px-5 py-3 sm:px-6 dark:border-[#24201c] dark:bg-[#110f0d]/95">
          <div className="min-w-0">
            <h2 className="inline-flex items-center gap-2 font-display text-base font-semibold text-stone-900 dark:text-stone-100">
              <ShieldCheck className="h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400" />
              <span className="truncate">
                {showTechDetails
                  ? 'Connect AWS via Cross-Account IAM Role'
                  : 'Connect AWS Safely (Zero Passwords)'}
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
              {showTechDetails
                ? 'Official AWS STS AssumeRole + External ID — temporary 1-hour tokens, CloudTrail audited.'
                : 'Never share your AWS password or permanent keys — AWS issues temporary passes you can revoke in 1 click.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {onOpenExportDrawer && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenExportDrawer();
                }}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#d6c9b0] bg-[#fffdf8] px-3 text-xs font-semibold text-stone-800 transition-colors hover:border-orange-500 hover:text-orange-700 dark:border-[#342b23] dark:bg-[#0d0c0b] dark:text-stone-200 dark:hover:border-orange-500 dark:hover:text-orange-300"
              >
                <Box className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                <span>Download Pack Instead</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close cloud connection window"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-400 hover:bg-[#f2ece0] hover:text-stone-900 dark:hover:bg-[#1a1613] dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Wide Landscape 2-Column Body */}
        <div className="studio-scroll flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-5">
            {/* LEFT COLUMN: Trust Flow + Step 1 Access Level + Permission Proof */}
            <div className="space-y-3.5 md:col-span-6">
              <AwsTrustMiniDiagram compact />

              {/* Step 1: Choose Access Level */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                  1. Choose how much access to allow
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setAccessMode('read-only')}
                    className={`rounded-xl border p-2.5 text-left transition-all ${
                      accessMode === 'read-only'
                        ? 'border-orange-500 bg-orange-50/80 dark:border-orange-500 dark:bg-orange-500/12'
                        : 'border-[#e4dac5] bg-[#fbf7ee] hover:border-orange-400/60 dark:border-[#26211c] dark:bg-[#13110f]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-950 dark:text-stone-100">
                        <Eye className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                        <span>Read-Only Audit</span>
                      </span>
                      <span className="rounded bg-emerald-600/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                        Safest
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-stone-600 dark:text-stone-400">
                      Inspects real costs &amp; S3 security only. Cannot create, change, or delete anything.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAccessMode('deploy')}
                    className={`rounded-xl border p-2.5 text-left transition-all ${
                      accessMode === 'deploy'
                        ? 'border-orange-500 bg-orange-50/80 dark:border-orange-500 dark:bg-orange-500/12'
                        : 'border-[#e4dac5] bg-[#fbf7ee] hover:border-orange-400/60 dark:border-[#26211c] dark:bg-[#13110f]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-950 dark:text-stone-100">
                        <Rocket className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                        <span>Scoped Deploy</span>
                      </span>
                      <span className="rounded bg-orange-600/15 px-1.5 py-0.5 text-[10px] font-semibold text-orange-800 dark:bg-orange-500/20 dark:text-orange-300">
                        Docker + Pause
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-stone-600 dark:text-stone-400">
                      Adds launching Docker App Boxes &amp; pausing idle apps. Still zero delete or admin access.
                    </p>
                  </button>
                </div>
              </div>

              {/* Transparent Can Do / Cannot Ever Do Permission Proof */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#e6decb] bg-[#fbf7ee] p-3 sm:grid-cols-2 dark:border-[#24201c] dark:bg-[#12100e]">
                <div className="space-y-1.5">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>What this role CAN do</span>
                  </p>
                  <ul className="space-y-1 text-[11px] leading-snug text-stone-700 dark:text-stone-300">
                    {allowedList.map((item) => (
                      <li key={item} className="flex items-start gap-1.5">
                        <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-1.5 border-t border-[#e6decb] pt-2.5 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3 dark:border-[#24201c]">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-red-700 dark:text-red-400">
                    <Ban className="h-3.5 w-3.5" />
                    <span>What it CANNOT ever do</span>
                  </p>
                  <ul className="space-y-1 text-[11px] leading-snug text-stone-700 dark:text-stone-300">
                    {NEVER_ALLOWED.map((item) => (
                      <li key={item} className="flex items-start gap-1.5">
                        <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-red-500 dark:bg-red-400" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e6decb] pt-2 text-[11px] text-stone-500 sm:col-span-2 dark:border-[#24201c] dark:text-stone-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="h-3 w-3 text-orange-600 dark:text-orange-400" />
                    <span>
                      Logged in your <strong>AWS CloudTrail</strong>
                    </span>
                  </span>
                  <span>
                    <strong>Revoke in 1 click:</strong> delete{' '}
                    <code className="font-mono text-[10px] text-stone-700 dark:text-orange-300">
                      {bundle?.stackName || 'MyClearCloud-ReadOnly-Access'}
                    </code>
                  </span>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Step 2 Download/AWS + Step 3 Role ARN + Consent */}
            <div className="flex flex-col justify-between space-y-3.5 md:col-span-6 md:border-l md:border-[#e6decb] md:pl-5 dark:md:border-[#24201c]">
              {/* Step 2: Download Permission File & Open AWS */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                    {showTechDetails
                      ? `2. Deploy ${accessMode === 'read-only' ? 'Read-Only' : 'Scoped Deploy'} stack (${region})`
                      : '2. Download permission file & approve in AWS'}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadYaml}
                      disabled={!bundle}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-[#dfd5c1] bg-[#f5efe3] px-2.5 text-[11px] font-medium text-stone-800 hover:border-orange-500/50 dark:border-[#2e261f] dark:bg-[#171412] dark:text-stone-200"
                    >
                      <Download className="h-3 w-3" />
                      <span>{showTechDetails ? '.yaml' : 'Permission File'}</span>
                    </button>
                    {bundle && (
                      <a
                        href={bundle.consoleLaunchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-7 items-center gap-1 rounded-md bg-orange-600 px-2.5 text-[11px] font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                      >
                        <span>{showTechDetails ? 'Open AWS Console' : 'Open AWS Dashboard'}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>

                {!showTechDetails && (
                  <p className="text-[11px] leading-relaxed text-stone-600 dark:text-stone-400">
                    Upload the downloaded file in AWS CloudFormation and approve it. AWS will show a
                    safe Role ARN (starts with{' '}
                    <code className="font-mono text-[11px]">arn:aws:iam::</code>).
                  </p>
                )}

                {bundle && (
                  <>
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-[#e4dac5] bg-[#f5efe3] px-3 py-2 text-xs dark:border-[#26211c] dark:bg-[#141210]">
                      <div className="min-w-0">
                        <span className="text-[10px] font-medium text-stone-500 dark:text-stone-400">
                          {showTechDetails
                            ? 'Unique External ID (prevents confused-deputy access)'
                            : 'Your unique safety code (already embedded in the file)'}
                        </span>
                        <p className="truncate font-mono text-xs text-stone-900 dark:text-orange-300">
                          {bundle.externalId}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(bundle.externalId, 'ext')}
                        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[#dfd5c1] bg-[#fffdf8] px-2 text-[11px] font-medium text-stone-700 hover:border-orange-500/50 dark:border-[#2e261f] dark:bg-[#0e0d0c] dark:text-stone-200"
                      >
                        {copiedKey === 'ext' ? (
                          <Check className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedKey === 'ext' ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => setShowYaml((prev) => !prev)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-orange-300"
                      >
                        {showYaml ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {showYaml
                            ? 'Hide exact AWS permissions (CloudFormation YAML)'
                            : 'Inspect exact AWS permissions (CloudFormation YAML)'}
                        </span>
                      </button>

                      {showYaml && (
                        <div className="relative mt-2">
                          <pre className="max-h-36 overflow-auto rounded-lg border border-[#2a231c] bg-[#0a0908] p-3 font-mono text-[11px] leading-relaxed text-orange-100/90">
                            {bundle.yamlTemplate}
                          </pre>
                          <button
                            type="button"
                            onClick={() => handleCopy(bundle.yamlTemplate, 'yaml')}
                            className="absolute top-2 right-2 inline-flex h-7 items-center gap-1 rounded-md border border-[#3a3027] bg-[#161311] px-2 text-[11px] font-medium text-stone-200 hover:border-orange-500/60"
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
                  </>
                )}
              </div>

              {/* Step 3: Paste & Verify Role ARN */}
              <div className="space-y-3 border-t border-[#e6decb] pt-4 dark:border-[#24201c]">
                <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                  {showTechDetails ? (
                    <>
                      3. Paste the <code className="font-mono">ClearCloudRoleArn</code> output
                    </>
                  ) : (
                    '3. Paste the Role ARN from AWS below'
                  )}
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400">
                      Account Name
                    </label>
                    <input
                      type="text"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      maxLength={80}
                      className="mt-1 h-9 w-full rounded-lg border border-[#dfd5c1] bg-[#f5efe3] px-2.5 text-xs text-stone-900 focus:border-orange-500 focus:outline-none dark:border-[#2e261f] dark:bg-[#171412] dark:text-stone-100"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400">
                      {showTechDetails ? 'IAM Role ARN' : 'AWS Role ARN (Connection Key)'}
                    </label>
                    <input
                      type="text"
                      required
                      value={roleArn}
                      onChange={(e) => setRoleArn(e.target.value)}
                      placeholder={`arn:aws:iam::123456789012:role/${
                        accessMode === 'read-only'
                          ? 'MyClearCloudReadOnlyRole'
                          : 'ClearCloudControlPlaneRole'
                      }`}
                      className="mt-1 h-9 w-full rounded-lg border border-[#dfd5c1] bg-[#f5efe3] px-2.5 font-mono text-xs text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:outline-none dark:border-[#2e261f] dark:bg-[#171412] dark:text-stone-100 dark:placeholder:text-stone-500"
                    />
                  </div>
                </div>

                {/* Mandatory Legal Consent Gate */}
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#dfd5c1] bg-[#fbf7ee] p-3 text-[11px] leading-relaxed text-stone-700 transition-colors hover:border-orange-500/50 dark:border-[#2a231c] dark:bg-[#13110f] dark:text-stone-300">
                  <input
                    type="checkbox"
                    checked={legalAccepted}
                    onChange={(e) => {
                      onLegalAcceptedChange(e.target.checked);
                      if (e.target.checked && feedback?.type === 'err') {
                        setFeedback(null);
                      }
                    }}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-stone-400 accent-orange-600 dark:accent-orange-500"
                  />
                  <span>
                    I have read and agree to the{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onOpenLegal('privacy', true);
                      }}
                      className="font-semibold text-orange-700 underline underline-offset-2 hover:text-orange-600 dark:text-orange-400 dark:hover:text-orange-300"
                    >
                      Privacy Policy
                    </button>{' '}
                    and{' '}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onOpenLegal('terms', true);
                      }}
                      className="font-semibold text-orange-700 underline underline-offset-2 hover:text-orange-600 dark:text-orange-400 dark:hover:text-orange-300"
                    >
                      Terms of Service
                    </button>
                    . I confirm I am authorized to connect this AWS account via a scoped IAM Role
                    and understand AWS bills live cloud resources directly to my AWS account.
                  </span>
                </label>

                {feedback && (
                  <p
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
            </div>
          </div>
        </div>

        {/* Pinned Footer Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#e6decb] bg-[#fbf7ee]/90 px-5 py-3 sm:px-6 dark:border-[#24201c] dark:bg-[#110f0d]/95">
          <span className="text-[11px] text-stone-500 dark:text-stone-400">
            {!legalAccepted
              ? 'Accept the Privacy Policy & Terms above to enable connecting.'
              : isSignedIn
                ? 'Connection syncs privately to your signed-in account.'
                : 'Sign in with Google to save this connection across devices.'}
          </span>
          <button
            type="submit"
            disabled={verifying || !roleArn.trim() || !legalAccepted}
            className="glow-orange-cta inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-5 text-xs font-semibold text-white hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
          >
            <span>
              {verifying
                ? 'Verifying...'
                : accessMode === 'read-only'
                  ? 'Verify & Connect Read-Only'
                  : 'Verify & Connect Deploy'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
