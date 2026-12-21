import { useEffect, useState } from 'react';
import { Check, Copy, Download, ExternalLink, ShieldCheck, X } from 'lucide-react';
import {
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
  isSignedIn: boolean;
  onSaveConnection: (payload: {
    accountProfile: AccountProfile;
    label: string;
    roleArn: string;
    externalId: string;
    region: AwsRegion;
  }) => Promise<void>;
  onClose: () => void;
}

export function AwsConnectModal({
  isOpen,
  region,
  accountProfile,
  existingRoleArn,
  existingExternalId,
  isSignedIn,
  onSaveConnection,
  onClose,
}: AwsConnectModalProps) {
  const [bundle, setBundle] = useState<CloudFormationBundle | null>(null);
  const [roleArn, setRoleArn] = useState(existingRoleArn || '');
  const [label, setLabel] = useState(
    accountProfile === 'prod-aws'
      ? 'Production AWS'
      : accountProfile === 'staging-aws'
        ? 'Staging AWS'
        : 'Personal AWS'
  );
  const [copiedKey, setCopiedKey] = useState<'yaml' | 'ext' | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; message: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setFeedback(null);
    setRoleArn(existingRoleArn || '');
    fetchCloudFormationTemplate(region, existingExternalId).then((res) => {
      if (active && res) setBundle(res);
    });
    return () => {
      active = false;
    };
  }, [isOpen, region, existingRoleArn, existingExternalId]);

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
    a.download = `clearcloud-iam-role-${region}.yaml`;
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
        label: label.trim() || 'AWS Account',
        roleArn: roleArn.trim(),
        externalId: bundle.externalId,
        region,
      });
      setFeedback({ type: 'ok', message: res.message });
    } catch (err) {
      setFeedback({
        type: 'err',
        message: err instanceof Error ? err.message : 'Failed to save AWS role connection.',
      });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div
      className="fixed inset-x-0 top-14 bottom-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs sm:top-16 sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#e6decb] bg-[#fffdf8] shadow-2xl dark:border-[#2a221b] dark:bg-[#0e0d0c] dark:shadow-[0_0_48px_rgba(249,115,22,0.2)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e6decb] px-5 py-4 dark:border-[#24201c]">
          <div>
            <h2 className="inline-flex items-center gap-2 font-display text-base font-semibold text-stone-900 dark:text-stone-100">
              <ShieldCheck className="h-4 w-4 text-orange-600 dark:text-orange-400" />
              <span>Connect AWS via Scoped IAM Role</span>
            </h2>
            <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
              Zero permanent access keys — deploys a least-privilege CloudFormation role.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AWS role setup"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-400 hover:bg-[#f2ece0] hover:text-stone-900 dark:hover:bg-[#1a1613] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Step 1: Deploy CloudFormation Stack */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                1. Deploy the scoped CloudFormation stack in AWS ({region})
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadYaml}
                  disabled={!bundle}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[#dfd5c1] bg-[#f5efe3] px-2.5 text-[11px] font-medium text-stone-800 hover:border-orange-500/50 dark:border-[#2e261f] dark:bg-[#171412] dark:text-stone-200"
                >
                  <Download className="h-3 w-3" />
                  <span>.yaml</span>
                </button>
                {bundle && (
                  <a
                    href={bundle.consoleLaunchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-7 items-center gap-1 rounded-md bg-orange-600 px-2.5 text-[11px] font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                  >
                    <span>Open AWS Console</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>

            {bundle && (
              <>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#e4dac5] bg-[#f5efe3] px-3 py-2 text-xs dark:border-[#26211c] dark:bg-[#141210]">
                  <div className="min-w-0">
                    <span className="text-[10px] font-medium text-stone-500 dark:text-stone-400">
                      Unique External ID (prevents confused-deputy access)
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
                    {copiedKey === 'ext' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedKey === 'ext' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <div className="relative">
                  <pre className="max-h-40 overflow-auto rounded-lg border border-[#2a231c] bg-[#0a0908] p-3 font-mono text-[11px] leading-relaxed text-orange-100/90">
                    {bundle.yamlTemplate}
                  </pre>
                  <button
                    type="button"
                    onClick={() => handleCopy(bundle.yamlTemplate, 'yaml')}
                    className="absolute top-2 right-2 inline-flex h-7 items-center gap-1 rounded-md border border-[#3a3027] bg-[#161311] px-2 text-[11px] font-medium text-stone-200 hover:border-orange-500/60"
                  >
                    {copiedKey === 'yaml' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedKey === 'yaml' ? 'Copied' : 'Copy YAML'}</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Step 2: Paste & Verify Role ARN */}
          <form onSubmit={handleVerifyAndSave} className="space-y-3 border-t border-[#e6decb] pt-4 dark:border-[#24201c]">
            <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
              2. Paste the <code className="font-mono">ClearCloudRoleArn</code> output
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400">
                  Account Label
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
                  IAM Role ARN
                </label>
                <input
                  type="text"
                  required
                  value={roleArn}
                  onChange={(e) => setRoleArn(e.target.value)}
                  placeholder="arn:aws:iam::123456789012:role/ClearCloudControlPlaneRole"
                  className="mt-1 h-9 w-full rounded-lg border border-[#dfd5c1] bg-[#f5efe3] px-2.5 font-mono text-xs text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:outline-none dark:border-[#2e261f] dark:bg-[#171412] dark:text-stone-100 dark:placeholder:text-stone-500"
                />
              </div>
            </div>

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

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-stone-500 dark:text-stone-400">
                {isSignedIn
                  ? 'Role ARN syncs privately to your signed-in cloud account.'
                  : 'Sign in with Google to save this role across devices.'}
              </span>
              <button
                type="submit"
                disabled={verifying || !roleArn.trim()}
                className="glow-orange-cta inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-500 disabled:opacity-45 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
              >
                <span>{verifying ? 'Verifying...' : 'Verify & Save Role'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
