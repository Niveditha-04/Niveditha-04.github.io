// Descriptive alt text for figures copied in from project repos, keyed by
// project/paper slug. Falls back to a generic description when a slug isn't listed.
export const figureAlt: Record<string, string> = {
  "lendsight":
    "Three panel chart comparing a LightGBM model against a scorecard and a sub-grade baseline on ROC, KS statistic, and cumulative gains for loan default prediction.",
  "ticketgraph":
    "Horizontal bar chart of evaluation accuracy across five retrieval methods, with the hybrid graph and text approach reaching 23 of 23 correct against a flat RAG baseline's 5 of 23.",
  "fraudgraph":
    "Bar chart comparing precision, recall, and AUC-PR across five models, logistic regression, Random Forest, XGBoost, GraphSAGE, and GAT, on the Elliptic fraud detection benchmark, with error bars over 5 seeds.",
  "multimodal-ad-quality-scorer":
    "Six example pet ads with their ad copy, true label, predicted label and confidence score from the joint CLIP classifier, with an explanation for each flagged ad.",
  "mclust-gene-expression-clustering":
    "Six-panel scatter plot matrix of Mclust clustering results across principal component pairs, plus a 3D PCA projection, colored by cluster assignment.",
  "cerebrovascular-accident-prognosis":
    "Three confusion matrices comparing Random Forest, Decision Tree, and XGBoost on stroke prediction, each showing true versus predicted labels.",
  "bayesian-marketing-spend-optimization":
    "Horizontal bar chart of posterior baseline performance estimates for five marketing channels: search, display, video, social, and email.",
  "neural-image-caption-generation":
    "Diagram of a CNN encoder producing a feature vector from an image of a tiger, fed into an RNN decoder that generates the caption word by word.",
  "ml-vlsi-circuit-design":
    "Diagram of a mask bias model for optical proximity correction, trained on layout fragments and their bias and then used to predict the bias of a new fragment.",
  "fintech-crisis-marketing":
    "Diagram of a promotions, rewards, and retention loop: content marketing and TV ads drive referrals and CRED coins, which drive client satisfaction and loyalty programs.",
  "cluster-grid-computing-wireless-routing":
    "Overhead view of 100 wireless sensors as columns of varying height across a field, with the base station outside it, showing simulated battery energy.",
  "malware-classification-cuckoo":
    "Grouped bar chart of KNN-Boruta accuracy, precision, recall, specificity and F1-score across six malware families: ransomware, trojan horse, phishing, botnets, spyware and adware.",
  "brain-computer-interfaces-elderly-disabled":
    "Diagram of gait rehabilitation with a brain computer interface, linking the application and the EEG, EMG and motion capture signals to its users, companies and related examples such as wearable insoles and robotic exoskeletons.",
  "brain-tumor-globalnet-fusionnet":
    "Four brain MRI scans with predicted tumor severity (absence, mild, moderate, critical) and the segmented tumor region size for each.",
};
