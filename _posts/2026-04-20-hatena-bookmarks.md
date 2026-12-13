---
layout: post
title: "はてなブックマーク 2026年04月20日 の記事まとめ (3件)"
date: 2026-04-21 08:37:58 +0900
permalink: /2026/04/20/hatena-bookmarks/
excerpt: |-
  はてなブックマークで気になった記事をAIで要約してお届けします。2026年04月20日分の3件の記事をまとめました。
  - GitHub - NousResearch/hermes-agent: The agent that grows with you
  - chezmoi-dotfiles/dot_claude/skills/empirical-prompt-tuning/SKILL.md at main · mizchi/chezmoi-dotfiles
  - Vercel April 2026 security incident | Vercel Knowledge Base 
---
はてなブックマークで気になった記事をAIで要約してお届けします。
2026年04月20日分の3件の記事をまとめました。

## 1. GitHub - NousResearch/hermes-agent: The agent that grows with you

**URL:** [https://github.com/nousresearch/hermes-agent](https://github.com/nousresearch/hermes-agent)

### AI要約

**要点**

*   経験からスキルを自律的に学習・改善し、ユーザーの理解を深める自己改善型のAIエージェント。
*   OpenAIやHugging Faceなど、多様な大規模言語モデル（LLM）を自由に選択・切り替え可能。
*   Telegramなど複数のメッセージングアプリやターミナルから利用でき、クラウド上でどこでも動作。
*   タスクの自動化、並列処理に対応し、低コストで柔軟な運用を実現。

**詳細な要約**

Nous Researchが開発した「Hermes Agent」は、ユーザーと共に成長する自己改善型のAIエージェントです。最大の特長は、経験から新しいスキルを自律的に学習・生成し、使用中にそのスキルを改善し続ける「組み込みの学習ループ」を持っている点です。これにより、過去の会話を検索して知識を定着させ、ユーザーの意図や好みをセッションをまたいで深く理解するようになります。

このエージェントは、OpenAI、Hugging Face、NVIDIA NIMなど200以上のモデルに対応するOpenRouterを含む、様々な大規模言語モデル（LLM）プロバイダーと連携可能で、コマンド一つでモデルを自由に切り替えられます。利用する環境も柔軟で、TelegramやDiscord、Slackなどの主要なメッセージングアプリはもちろん、高機能なターミナルインターフェースからも対話できます。クラウド上の仮想マシンで動作させれば、低コストなVPSからGPUクラスターまで、様々なインフラで利用でき、アイドル時にはほぼ費用がかからないサーバレス構成も可能です。

また、内蔵されたスケジューラにより、日報作成やバックアップといったタスクを自然言語で自動実行したり、サブエージェントを生成して並列で作業を進めたりすることもできます。このようにHermes Agentは、高度な学習能力と高い柔軟性、そして広範な互換性を兼ね備え、ユーザーの多様なニーズに応えるパーソナルなAIアシスタントとして機能します。

---

## 2. chezmoi-dotfiles/dot_claude/skills/empirical-prompt-tuning/SKILL.md at main · mizchi/chezmoi-dotfiles

**URL:** [https://github.com/mizchi/chezmoi-dotfiles/blob/main/dot_claude/skills/empirical-prompt-tuning/SKILL.md](https://github.com/mizchi/chezmoi-dotfiles/blob/main/dot_claude/skills/empirical-prompt-tuning/SKILL.md)

### AI要約

*   AIエージェントへの指示文（プロンプト）を、客観的な実行者に試させ、効果的に改善する手法です。
*   プロンプト作成者の主観的バイアスを排除し、エージェントの自己申告と複数の定量的な評価指標で多角的に検証します。
*   プロンプトの新規作成・改訂時や、エージェントの動作に問題がある際に、指示の不明瞭点を特定し、改善が頭打ちになるまで反復します。

「Empirical Prompt Tuning」は、AIエージェントに与える指示文（プロンプトやスキル）の質を客観的に高めるための反復改善手法です。プロンプト作成者自身は、自分の書いた指示が明瞭だと思い込みがちですが、実際にはAIエージェントが意図通りに動かないことがあります。この手法は、作成者のバイアスを排除し、「白紙の」新しいAIエージェントに指示を実行させ、その結果を詳細に評価することでプロンプトを改善します。

主な目的は、新規プロンプト作成時や既存プロンプトの改訂時、あるいはエージェントの挙動が期待と異なる場合に、指示の曖昧さを特定し、解消することです。ワークフローとしては、まず指示文の説明と内容の整合性を確認し、次に評価シナリオと要件チェックリスト（成果物の達成度を測る項目）を用意します。そして、新しいAIエージェントにシナリオを実行させ、エージェント自身の不明瞭点や裁量補完の報告と、成功/失敗、精度、ツール使用回数、所要時間、再試行回数といった定量的な指標の両面で評価します。評価で明らかになった不明瞭点を修正し、新しいエージェントで再度評価するというサイクルを、改善が頭打ちになるまで繰り返します。これにより、AIエージェントへの指示をより堅牢で明確なものにし、期待通りの動作を実現します。

---

## 3. Vercel April 2026 security incident | Vercel Knowledge Base

**URL:** [https://vercel.com/kb/bulletin/vercel-april-2026-security-incident](https://vercel.com/kb/bulletin/vercel-april-2026-security-incident)

### AI要約

箇条書き要点：
*   Vercelの内部システムが不正アクセスを受け、従業員が使用するサードパーティAIツールの侵害が発端。
*   一部顧客の非機密環境変数（APIキー、トークンなど）が侵害された可能性があり、資格情報の変更を推奨。
*   Vercelアカウントの二段階認証有効化や機密環境変数機能の活用を呼びかけ。

詳細要約：
Vercelは2026年4月、内部システムへの不正アクセスというセキュリティインシデントを確認したと発表しました。この攻撃は、Vercel従業員が利用していたサードパーティAIツール「Context.ai」の侵害に端を発し、攻撃者は従業員のGoogle Workspaceアカウントを乗っ取ることで、Vercelの一部の環境および「機密ではない」とマークされた環境変数（APIキー、トークン、データベース資格情報など）にアクセスした可能性があります。機密とマークされた環境変数へのアクセスは確認されていません。

Vercelは、影響を受けた顧客に対し、直ちに資格情報を変更するよう連絡を取りました。現在、専門家や法執行機関と協力して詳細な調査を進めており、サービスは引き続き運用されています。顧客には、侵害された可能性のある非機密環境変数を速やかに変更すること、機密環境変数機能を活用して情報を保護すること、そしてVercelアカウントに二段階認証を設定することを強く推奨しています。

---

*この記事は、はてなブックマークのRSSフィードから自動生成されました。*  
*要約はAI（Gemini）によって生成されており、元記事の内容を正確に反映していない場合があります。*  
*詳細な内容については、各URLから元記事をご確認ください。*
