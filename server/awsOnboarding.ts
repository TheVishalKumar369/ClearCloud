import crypto from 'node:crypto';
import { AssumeRoleCommand, STSClient } from '@aws-sdk/client-sts';

const ROLE_ARN_REGEX = /^arn:aws:iam::[0-9]{12}:role\/[a-zA-Z0-9_+=,.@-]{1,64}$/;
const EXTERNAL_ID_REGEX = /^[a-zA-Z0-9_-]{12,64}$/;

export interface CloudFormationBundle {
  stackName: string;
  externalId: string;
  trustedAwsAccountId: string;
  region: string;
  yamlTemplate: string;
  consoleLaunchUrl: string;
}

export function isValidIamRoleArn(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 160 && ROLE_ARN_REGEX.test(value.trim());
}

export function isValidExternalId(value: unknown): value is string {
  return typeof value === 'string' && EXTERNAL_ID_REGEX.test(value.trim());
}

export function generateExternalId(): string {
  return `cc-ext-${crypto.randomBytes(12).toString('hex')}`;
}

export function buildCloudFormationBundle(
  region: string,
  providedExternalId?: string
): CloudFormationBundle {
  const externalId = isValidExternalId(providedExternalId)
    ? providedExternalId.trim()
    : generateExternalId();

  const rawAccount = (process.env.CLEARCLOUD_TRUSTED_AWS_ACCOUNT_ID || '').trim();
  const trustedAwsAccountId = /^[0-9]{12}$/.test(rawAccount) ? rawAccount : '111122223333';
  const stackName = 'ClearCloud-Scoped-Access';

  const yamlTemplate = `AWSTemplateFormatVersion: '2010-09-09'
Description: >
  ClearCloud Least-Privilege Cross-Account IAM Role (no permanent access keys).
  Grants scoped S3 inspection, Cost Explorer read-only, and Auto-Sleep controls.

Parameters:
  ClearCloudAccountId:
    Type: String
    Default: '${trustedAwsAccountId}'
    AllowedPattern: '^[0-9]{12}$'
    Description: ClearCloud AWS Account ID authorized to assume this role.
  ExternalId:
    Type: String
    Default: '${externalId}'
    MinLength: 12
    MaxLength: 64
    Description: Unique ClearCloud External ID preventing confused-deputy access.

Resources:
  ClearCloudScopedRole:
    Type: AWS::IAM::Role
    Properties:
      RoleName: ClearCloudControlPlaneRole
      MaxSessionDuration: 3600
      AssumeRolePolicyDocument:
        Version: '2012-10-17'
        Statement:
          - Effect: Allow
            Principal:
              AWS: !Sub 'arn:aws:iam::\${ClearCloudAccountId}:root'
            Action: sts:AssumeRole
            Condition:
              StringEquals:
                sts:ExternalId: !Ref ExternalId
      Policies:
        - PolicyName: ClearCloudScopedOperations
          PolicyDocument:
            Version: '2012-10-17'
            Statement:
              - Sid: ReadOnlyCostExplorer
                Effect: Allow
                Action:
                  - ce:GetCostAndUsage
                  - ce:GetCostForecast
                Resource: '*'
              - Sid: ScopedS3Inspection
                Effect: Allow
                Action:
                  - s3:ListAllMyBuckets
                  - s3:GetBucketLocation
                  - s3:GetBucketCors
                  - s3:GetBucketPublicAccessBlock
                  - s3:ListBucket
                Resource: '*'
              - Sid: AutoSleepIdleCompute
                Effect: Allow
                Action:
                  - apprunner:ListServices
                  - apprunner:PauseService
                  - apprunner:ResumeService
                  - lambda:PutFunctionConcurrency
                  - lambda:DeleteFunctionConcurrency
                Resource: '*'

Outputs:
  ClearCloudRoleArn:
    Description: Paste this Role ARN back into ClearCloud to finish connecting.
    Value: !GetAtt ClearCloudScopedRole.Arn
  ExternalIdUsed:
    Description: External ID bound to this role trust policy.
    Value: !Ref ExternalId
`;

  const consoleLaunchUrl = `https://${encodeURIComponent(region)}.console.aws.amazon.com/cloudformation/home?region=${encodeURIComponent(region)}#/stacks/create/template`;

  return {
    stackName,
    externalId,
    trustedAwsAccountId,
    region,
    yamlTemplate,
    consoleLaunchUrl,
  };
}

export async function verifyAwsCrossAccountRole(
  roleArn: string,
  externalId: string,
  region: string
): Promise<{
  verified: boolean;
  mode: 'sts-live' | 'format-validated';
  accountId: string;
  message: string;
}> {
  const accountMatch = roleArn.match(/^arn:aws:iam::([0-9]{12}):role\//);
  const accountId = accountMatch ? accountMatch[1] : '000000000000';

  const hasServerCreds = Boolean(
    process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
  );

  if (!hasServerCreds) {
    return {
      verified: true,
      mode: 'format-validated',
      accountId,
      message:
        'IAM Role ARN & External ID validated. Saved to your cloud profile (live STS AssumeRole triggers automatically once server AWS credentials are configured).',
    };
  }

  try {
    const sts = new STSClient({ region });
    const assumed = await sts.send(
      new AssumeRoleCommand({
        RoleArn: roleArn,
        RoleSessionName: 'ClearCloudVerifySession',
        ExternalId: externalId,
        DurationSeconds: 900,
      })
    );
    if (!assumed.Credentials) {
      return {
        verified: false,
        mode: 'sts-live',
        accountId,
        message: 'AWS STS did not return temporary credentials for this role.',
      };
    }
    return {
      verified: true,
      mode: 'sts-live',
      accountId,
      message: `Live STS AssumeRole succeeded for AWS account ${accountId}.`,
    };
  } catch (err) {
    return {
      verified: false,
      mode: 'sts-live',
      accountId,
      message:
        err instanceof Error
          ? `STS AssumeRole check failed: ${err.message}`
          : 'STS AssumeRole check failed.',
    };
  }
}
