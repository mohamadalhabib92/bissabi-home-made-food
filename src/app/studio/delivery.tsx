import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking } from 'react-native';
import { useData, useL } from '@/lib/data';
import { dayCH, parseDay, todayISO } from '@/lib/dates';
import {
  OFCO_DELIVERY_FORM_URL,
  basisLabel,
  deliveryEligibility,
  privateKitchenState,
  sellerDeliveryEnabled,
} from '@/lib/deliveryModes';
import { pushKitchenDelivery } from '@/lib/kitchenDelivery';
import type { Cook } from '@/lib/model';
import { sellerKindOf } from '@/lib/seller';
import { Badge, Button, Card, Empty, Field, H2, ListItem, Muted, Notice, Screen, Segmented, Spacer, Toggle } from '@/ui/kit';

/**
 * Liste de départ du vendeur : annonce OFCO du lieu de préparation, limite de 3 mois en cuisine privée,
 * annonce OFCO de livreur (ou licence LADB de traiteur), puis activation de la livraison.
 * Réponse de la Police cantonale du commerce du 3 décembre 2026.
 */
export default function DeliverySetup() {
  const { myCook, setCooks } = useData();
  const { L } = useL();
  const router = useRouter();
  const [announceDate, setAnnounceDate] = useState(myCook?.ofcoDeliveryDeclaredAt ? dayCH(myCook.ofcoDeliveryDeclaredAt) : '');
  const [ref, setRef] = useState(myCook?.ofcoDeliveryRef ?? '');
  const [noService, setNoService] = useState(myCook?.noOnsiteServiceAttested ?? false);
  const [filed, setFiled] = useState(myCook?.ofcoDeliveryStatus === 'declared' || myCook?.ofcoDeliveryStatus === 'verified');
  const [licence, setLicence] = useState(myCook?.ladbLicenceStatus === 'declared' || myCook?.ladbLicenceStatus === 'verified');
  const [licenceRef, setLicenceRef] = useState(myCook?.ladbLicenceRef ?? '');
  const [premises, setPremises] = useState<'private' | 'professional'>(myCook?.premisesKind ?? (myCook && sellerKindOf(myCook) === 'caterer' ? 'professional' : 'private'));
  const [started, setStarted] = useState(myCook?.activityStartedAt ? dayCH(myCook.activityStartedAt) : '');
  const [delivers, setDelivers] = useState(myCook?.delivers ?? false);
  if (!myCook) return <Screen><Empty title={L('Créez d’abord votre profil', 'Create your profile first')} /></Screen>;
  const caterer = sellerKindOf(myCook) === 'caterer';
  const verifiedOfco = myCook.ofcoDeliveryStatus === 'verified';
  const verifiedLicence = myCook.ladbLicenceStatus === 'verified';
  const date = announceDate.trim() ? parseDay(announceDate) : null;
  const startDate = started.trim() ? parseDay(started) : null;
  const dateErr = announceDate.trim() && !date ? L('Date au format JJ.MM.AAAA', 'Date as DD.MM.YYYY') : date && date > todayISO() ? L('Date dans le futur', 'Date in the future') : null;
  const startErr = started.trim() && !startDate ? L('Date au format JJ.MM.AAAA', 'Date as DD.MM.YYYY') : startDate && startDate > todayISO() ? L('Date dans le futur', 'Date in the future') : null;
  const patch = (next: Partial<Cook>) => setCooks((l) => l.map((c) => (c.id === myCook.id ? { ...c, ...next } : c)));
  // Un statut « verified » posé par un admin n’est jamais abaissé ici : seule l’attestation du vendeur est écrite.
  const ofcoStatus: Cook['ofcoDeliveryStatus'] = verifiedOfco ? 'verified' : filed && date && noService ? 'declared' : 'none';
  const licenceStatus: Cook['ladbLicenceStatus'] = verifiedLicence ? 'verified' : caterer && licence ? 'declared' : 'none';
  const draft: Cook = {
    ...myCook,
    ofcoDeliveryStatus: ofcoStatus,
    ofcoDeliveryDeclaredAt: date ?? myCook.ofcoDeliveryDeclaredAt,
    noOnsiteServiceAttested: noService,
    ladbLicenceStatus: licenceStatus,
  };
  const elig = deliveryEligibility(draft);
  const saveDisabled = !!dateErr || !!startErr;
  const save = () => {
    const next: Partial<Cook> = {
      ofcoDeliveryStatus: ofcoStatus,
      ofcoDeliveryDeclaredAt: date ?? myCook.ofcoDeliveryDeclaredAt,
      ofcoDeliveryRef: ref.trim() || undefined,
      noOnsiteServiceAttested: noService,
      ladbLicenceStatus: licenceStatus,
      ladbLicenceRef: licenceRef.trim() || undefined,
      premisesKind: premises,
      activityStartedAt: startDate ?? myCook.activityStartedAt,
      // Sans conditions remplies, la livraison est coupée. Le retrait reste.
      delivers: elig.allowed && delivers,
    };
    patch(next);
    // Meilleur effort : sans compte ou sans serveur, la copie locale reste la référence.
    void pushKitchenDelivery({ ...myCook, ...next });
    router.back();
  };
  const toggleDelivers = (on: boolean) => setDelivers(on && elig.allowed);
  const kitchen = privateKitchenState({ ...myCook, premisesKind: premises, activityStartedAt: startDate ?? myCook.activityStartedAt }, todayISO());
  const ofcoOk = myCook.ofcoStatus === 'ofco_verified';
  return (
    <Screen>
      <Muted>{L(
        'Retrait : aucune licence nécessaire. Livraison : simple, sans service sur place, par vous. Bissabi ne livre pas.',
        'Pickup: no licence needed. Delivery: plain delivery, no service on site, by you. Bissabi does not deliver.',
      )}</Muted>
      <Spacer />
      <H2>{L('1. Lieu de préparation', '1. Place of preparation')}</H2>
      <Card>
        <ListItem
          icon="business-outline"
          title={L('Annonce OFCO du lieu de préparation', 'OFCO notification of the place of preparation')}
          subtitle={ofcoOk ? L('Vérifiée par Bissabi', 'Checked by Bissabi') : L('À faire auprès de l’OFCO avant de vendre. Le badge n’apparaît qu’après vérification de la pièce.', 'Do this with the OFCO before selling. The badge only appears once the document is checked.')}
          right={<Badge label={ofcoOk ? L('Vérifiée', 'Checked') : L('À faire', 'To do')} tone={ofcoOk ? 'success' : 'warning'} />}
        />
      </Card>
      <Spacer />
      <H2>{L('2. Cuisine privée : 3 mois', '2. Private kitchen: 3 months')}</H2>
      <Segmented
        value={premises}
        onChange={setPremises}
        options={[
          { label: L('Cuisine privée', 'Private kitchen'), value: 'private' as const },
          { label: L('Locaux professionnels', 'Professional premises'), value: 'professional' as const },
        ]}
      />
      {premises === 'private' ? (
        <>
          <Field label={L('Début de la vente depuis votre cuisine', 'Start of selling from your kitchen')} value={started} onChangeText={setStarted} placeholder="JJ.MM.AAAA" error={startErr} hint={L('L’OFCO tolère une cuisine privée 3 mois. Ensuite, des locaux adaptés sont exigés.', 'The OFCO tolerates a private kitchen for 3 months. After that, suitable premises are required.')} />
          {kitchen.state === 'running' ? <Notice tone="info" title={L(`Cuisine privée tolérée jusqu’au ${dayCH(kitchen.endsOn)}`, `Private kitchen tolerated until ${dayCH(kitchen.endsOn)}`)} text={L(`${kitchen.daysLeft} jours restants.`, `${kitchen.daysLeft} days left.`)} /> : null}
          {kitchen.state === 'ending' ? <Notice tone="warning" title={L(`Fin de la tolérance le ${dayCH(kitchen.endsOn)}`, `Tolerance ends on ${dayCH(kitchen.endsOn)}`)} text={L(`${kitchen.daysLeft} jours. Préparez des locaux adaptés et annoncez-les à l’OFCO.`, `${kitchen.daysLeft} days. Prepare suitable premises and notify them to the OFCO.`)} /> : null}
          {kitchen.state === 'ended' ? <Notice tone="danger" title={L('Les 3 mois sont écoulés', 'The 3 months are over')} text={L('Annoncez des locaux adaptés à l’OFCO avant de continuer à vendre.', 'Notify suitable premises to the OFCO before selling further.')} /> : null}
        </>
      ) : <Muted>{L('Annoncez ces locaux à l’OFCO.', 'Notify these premises to the OFCO.')}</Muted>}
      <Spacer />
      <H2>{L('3. Livraison', '3. Delivery')}</H2>
      {caterer ? (
        <>
          <Toggle label={L('Je suis titulaire d’une licence LADB de traiteur', 'I hold an LADB caterer licence')} value={licence} onChange={setLicence} hint={L('Vous livrez alors sous votre propre licence.', 'You then deliver under your own licence.')} />
          {licence ? <Field label={L('Référence de la licence (facultatif)', 'Licence reference (optional)')} value={licenceRef} onChangeText={setLicenceRef} /> : null}
        </>
      ) : null}
      {!(caterer && licence) ? (
        <>
          <Notice tone="info" title={L('Annonce de livreur à l’OFCO', 'Delivery-person notification to the OFCO')} text={L('Pour livrer vous-même, vous annoncez votre activité de livreur de denrées alimentaires à l’OFCO (art. 20 ODAlOUs). Aucune licence de traiteur n’est nécessaire pour une livraison simple.', 'To deliver yourself, you notify your food-delivery activity to the OFCO (art. 20 ODAlOUs). No caterer licence is needed for a plain delivery.')} />
          <Button variant="secondary" icon="open-outline" title={L('Ouvrir le formulaire de l’OFCO', 'Open the OFCO form')} onPress={() => { void Linking.openURL(OFCO_DELIVERY_FORM_URL); }} />
          <Spacer h={8} />
          <Toggle label={L('J’ai déposé l’annonce de livreur à l’OFCO', 'I filed the delivery-person notification with the OFCO')} value={filed} onChange={setFiled} />
          {filed ? <Field label={L('Date de l’annonce', 'Notification date')} value={announceDate} onChangeText={setAnnounceDate} placeholder="JJ.MM.AAAA" error={dateErr} /> : null}
          {filed ? <Field label={L('Référence de l’accusé (facultatif)', 'Acknowledgement reference (optional)')} value={ref} onChangeText={setRef} /> : null}
          <Toggle label={L('Je livre sans service sur place : pas de repas servi, pas de consommation sur le lieu de livraison', 'I deliver with no service on site: no meal served, no consumption at the delivery address')} value={noService} onChange={setNoService} />
        </>
      ) : null}
      {elig.allowed ? (
        <Notice tone="success" title={L('Livraison possible', 'Delivery possible')} text={L(`Livraison ${basisLabel(elig.basis, L)}.`, `Delivery ${basisLabel(elig.basis, L)}.`)} />
      ) : (
        <Notice tone="warning" title={L('Livraison pas encore possible', 'Delivery not yet possible')} text={[
          elig.missing.includes('ofco_delivery_announcement') ? L('Annonce de livreur à l’OFCO manquante (avec sa date).', 'Delivery-person notification to the OFCO missing (with its date).') : '',
          elig.missing.includes('no_onsite_service_attestation') ? L('Attestation « sans service sur place » manquante.', '“No service on site” attestation missing.') : '',
        ].filter(Boolean).join(' ')} />
      )}
      <Toggle label={L('Je livre mes commandes', 'I deliver my orders')} value={sellerDeliveryEnabled({ ...draft, delivers })} onChange={toggleDelivers} hint={L('Les clients voient la livraison seulement si les conditions ci-dessus sont remplies. Vous gardez le retrait.', 'Customers only see delivery when the conditions above are met. Pickup stays available.')} />
      <Spacer />
      <Button title={L('Enregistrer', 'Save')} icon="checkmark" disabled={saveDisabled} onPress={save} />
    </Screen>
  );
}
